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
    response.statusCode = 403
    return send({ kind: "Status", apiVersion: "v1", status: "Failure", reason: "Forbidden", code: 403 })
  }
  if (route === "/apis/project.openshift.io/v1/projects") {
    return send({ kind: "ProjectList", items: [{ metadata: { name: "demo" } }, { metadata: { name: "test-q" } }] })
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
  if (route.startsWith("/apis/metrics")) {
    if (requests.filter(url => url.pathname === route).length > 1) {
      metrics.items[0].timestamp = "2026-12-30T00:00:15Z"
      metrics.items[0].containers[0].usage = { cpu: "250m", memory: "22Mi" }
    }
    return send(metrics)
  }
  if (route === "/api/v1/namespaces/denied/pods") {
    response.statusCode = 403
    return send({ kind: "Status", apiVersion: "v1", status: "Failure", reason: "Forbidden", code: 403 })
  }
  if (route === "/api/v1/namespaces/test-q/pods") {
    if (url.searchParams.has("watch")) return stream(response)
    return send({ metadata: version, items: [{ ...pod, metadata: { ...metadata, namespace: "test-q", name: "worker", uid: "worker-uid" } }] })
  }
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
  function sendFrame(payload) {
    const data = Buffer.from(payload)
    socket.write(Buffer.concat([Buffer.from([130, data.length]), data]))
  }
  sendFrame("\x01fixture-shell\r\n")
  socket.on("data", chunk => {
    // The first masked WebSocket frame can carry the initial terminal size.
    // Wait for stdin (channel zero) before completing the synthetic exec.
    if (chunk.length < 7 || socket.writableEnded || (chunk[6] ^ chunk[2]) !== 0) return
    sendFrame("\x01input-received\r\n")
    sendFrame("\x03" + JSON.stringify({ status: "Success" }))
    socket.end(Buffer.from([136, 2, 3, 232]))
  })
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

  async function expect(token, key = "", timeout = 12000) {
    const start = key ? output.length : 0
    if (key) child.stdin.write(key)
    const deadline = Date.now() + timeout
    while (!output.slice(start).includes(token)) {
      if (child.exitCode !== null || Date.now() > deadline) {
        const last = output.slice(-240).replace(/\x1b\[[0-9;?<>:]*[a-zA-Z]/g, "")
        throw Error(`Missing ${token} after ${requests.length} fixture requests. Exit ${child.exitCode}. Last output: ${last}`)
      }
      await delay(25)
    }
  }

  try {
    await expect("Pods [demo]", "", 25000)
    await expect("123456n", "\r")
    await expect("tick-app")
    await expect("4Mi", "m")
    await expect("█", "", 25000)
    assert.ok(requests.filter(url => url.pathname.startsWith("/apis/metrics")).length >= 2)
    await expect("tick-sidecar", "\r")
    await expect("Events [web]", "e")
    await expect("test-event")
    await expect("Pods [demo]", "\x1b")
    await expect("Events [demo]", "E")
    await expect("Pods [demo]", "\x1b")
    await expect("Events [cluster]", "\x05")
    await expect("Pods [demo]", "\x1b")
    const pickerStart = output.length
    await expect("Namespaces", "n")
    await expect("test-q")
    const modal = output.slice(pickerStart)
    assert.match(modal, /\x1b\[\d+;\d+H/, "Picker should be positioned inside the dashboard")
    assert.ok(!modal.includes("\x1b[2J"))
    await expect("No matches", "qz")
    await expect("tick-sidecar", "\x1b")
    await expect("Contexts", "l")
    await expect("tick-sidecar", "\x1b")
    const beforeShell = requests.length
    output = ""
    await expect("Shell [demo/web/sidecar]", "r")
    await expect("fixture-shell")
    await expect("input-received", "echo test\r")
    await expect("tick-sidecar")
    assert.ok(!requests.slice(beforeShell).some(url => url.pathname.endsWith("/log")))
    assert.ok(requests.some(url => url.pathname === "/apis/project.openshift.io/v1/projects"))
    await expect("Namespaces", "n")
    await expect("test-q")
    child.stdin.write("q")
    await delay(120)
    const switchStart = output.length
    await expect("test-q]", "\r")
    assert.ok(!output.slice(switchStart).includes("\x1b[?1049l"), "Namespace selection must keep the alternate screen open")
    // Namespace switches now do a full-screen repaint (clear + rewrite) so
    // the previous namespace's pods don't ghost behind the new one.
    await expect("Namespaces", "n")
    await expect("test-q")
    await expect("No matches", "denied")
    await expect("Cannot list pods", "\r")
    child.stdin.write("\x1b")
    await delay(120)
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
