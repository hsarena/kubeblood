const assert = require("node:assert/strict")
const { spawn } = require("node:child_process")
const { createHash } = require("node:crypto")
const fs = require("node:fs")
const http = require("node:http")
const os = require("node:os")
const path = require("node:path")
const { setTimeout: delay } = require("node:timers/promises")

const metadata = { name: "web", namespace: "demo", uid: "test-uid", creationTimestamp: "2026-01-01T10:00:00Z" }
const pod = {
  kind: "Pod", apiVersion: "v1", metadata,
  spec: { containers: [{ name: "app" }, { name: "sidecar" }] },
  status: { phase: "Running" }
}
const metrics = {
  items: [{
    metadata, timestamp: "2026-12-30T00:00:00Z", window: "15s",
    containers: [{ name: "app", usage: { cpu: "123456n", memory: "14Mi" } }]
  }]
}
const active = new Set()
const requests = []
const version = { resourceVersion: "21" }

function stream(response) {
  active.add(response)
  response.on("close", () => active.delete(response))
  response.flushHeaders()
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  const route = url.pathname
  requests.push(url)
  response.setHeader("Content-Type", "application/json")
  const send = value => response.end(JSON.stringify(value))

  if (route === "/api/v1/namespaces") {
    return send({ kind: "NamespaceList", apiVersion: "v1", items: [{ metadata: { name: "demo" } }, { metadata: { name: "test-q" } }] })
  }
  if (route.endsWith("/events")) {
    const event = {
      kind: "Event", apiVersion: "v1", metadata, reason: "Started",
      message: "test-event", type: "Normal", involvedObject: metadata
    }
    if (!url.searchParams.has("watch")) return send({ kind: "EventList", apiVersion: "v1", metadata: version, items: [event] })
    stream(response)
    response.write(JSON.stringify({ type: "ADDED", object: event }) + "\n")
    return
  }
  if (route.endsWith("/log")) {
    const container = url.searchParams.get("container")
    response.setHeader("Content-Type", "text/plain")
    stream(response)
    response.write("stream-" + container + "\n")
    const timer = setInterval(() => response.write("tick-" + container + "\n"), 150)
    response.on("close", () => clearInterval(timer))
    return
  }
  if (route.endsWith("/pods/web")) return send(pod)
  if (route.startsWith("/apis/metrics")) return send(metrics)
  if (route === "/api/v1/namespaces/demo/pods") {
    if (url.searchParams.has("watch")) return stream(response)
    return send({ metadata: version, items: [pod] })
  }
  if (route === "/api/v1") {
    return send({
      kind: "APIResourceList", groupVersion: "v1",
      resources: [
        { name: "pods", kind: "Pod", namespaced: true },
        { name: "events", kind: "Event", namespaced: true },
        { name: "namespaces", kind: "Namespace", namespaced: false }
      ]
    })
  }
  if (route === "/api") return send({ kind: "APIVersions", versions: ["v1"] })
  send({ kind: "APIGroupList", groups: [] })
})

// A successful exec handshake exercises terminal restoration without starting a shell.
server.on("upgrade", (request, socket) => {
  const key = request.headers["sec-websocket-key"]
  if (!request.url.includes("/exec?") || !key) return socket.destroy()
  const accept = createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64")
  socket.write([
    "HTTP/1.1 101 Switching Protocols", "Connection: Upgrade", "Upgrade: websocket",
    "Sec-WebSocket-Protocol: v5.channel.k8s.io", "Sec-WebSocket-Accept: " + accept, "", ""
  ].join("\r\n"))
  for (const payload of ["\x01fixture-shell\r\n", "\x03" + JSON.stringify({ status: "Success" })]) {
    const data = Buffer.from(payload)
    socket.write(Buffer.concat([Buffer.from([130, data.length]), data]))
  }
  socket.end(Buffer.from([136, 2, 3, 232]))
})

const terminal = `import os,pty,sys,termios,fcntl,struct,select
pid,fd=pty.fork()
if pid==0:
    fcntl.ioctl(0,termios.TIOCSWINSZ,struct.pack("HHHH",32,110,0,0))
    os.execv("./kubeblood",["./kubeblood"])
while True:
    for source in select.select([fd,0],[],[])[0]:
        try: data=os.read(source,65536)
        except OSError: data=b""
        if not data:
            os.close(fd)
            sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid,0)[1]))
        os.write(1 if source==fd else fd,data)
`

async function check() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kubeblood-test-"))
  const config = path.join(root, "config")
  const env = { PATH: process.env.PATH, HOME: root, KUBECONFIG: config, TERM: "xterm-256color" }
  fs.writeFileSync(config, JSON.stringify({
    apiVersion: "v1", kind: "Config",
    clusters: [{ name: "demo", cluster: { server: "http://127.0.0.1:" + server.address().port } }],
    contexts: [{ name: "test", context: { cluster: "demo", user: "test", namespace: "demo" } }],
    users: [{ name: "test", user: {} }], "current-context": "test"
  }))
  const child = spawn("python3", ["-c", terminal], { env })
  const finished = new Promise(resolve => child.on("exit", resolve))
  let output = ""
  child.stdout.on("data", chunk => { output += chunk })
  child.stderr.on("data", chunk => { output += chunk })

  async function expect(token, key = "") {
    const start = key ? output.length : 0
    if (key) child.stdin.write(key)
    const deadline = Date.now() + 15000
    while (!output.slice(start).includes(token)) {
      if (Date.now() > deadline) throw Error("Missing terminal output: " + token + " after " + requests.length + " requests")
      await delay(25)
    }
  }

  try {
    await expect("Pods [demo]")
    await expect("123456n", "\r")
    await expect("tick-app")
    await expect("4Mi", "m")
    await expect("tick-sidecar", "\r")
    await expect("Events [web]", "e")
    await expect("test-event")
    await expect("Pods [demo]", "\x1b")
    await expect("Events [demo]", "E")
    await expect("Pods [demo]", "\x1b")
    await expect("Events [cluster]", "\x05")
    await expect("Pods [demo]", "\x1b")
    await expect("Namespaces", "n")
    await expect("No matches", "qz")
    await expect("tick-sidecar", "\x1b")
    await expect("Contexts", "l")
    await expect("tick-sidecar", "\x1b")
    const beforeShell = requests.length
    output = ""
    await expect("fixture-shell", "r")
    await expect("tick-sidecar")
    for (let i = 0; i < 80 && !requests.slice(beforeShell).some(url => url.pathname.endsWith("/log")); i++) {
      await delay(25)
    }
    assert.ok(requests.slice(beforeShell).some(url => url.searchParams.get("container") === "sidecar"))
    child.stdin.write("q")
    assert.equal(await Promise.race([finished, delay(5000, -1)]), 0)
    assert.ok(requests.some(url => url.searchParams.get("resourceVersion") === "21"))
    assert.ok(requests.some(url => url.pathname === "/api/v1/events"))
    assert.ok(requests.some(url => url.searchParams.get("fieldSelector") === "involvedObject.uid=test-uid"))
    assert.equal(active.size, 0)
    console.log("Terminal integration passed")
  } finally {
    child.stdin.end()
    server.closeAllConnections()
    server.close()
    fs.rmSync(root, { recursive: true, force: true })
  }
}

server.listen(0, "127.0.0.1", () => check().catch(error => {
  console.error(error.message)
  process.exitCode = 1
}))
