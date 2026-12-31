# Kubeblood

A keyboard-driven Kubernetes terminal console written in [Blood](https://github.com/anomalyco/blood), inspired by [Kubebox](https://github.com/astefanutti/kubebox). The upper panes show pods and container resources. The lower pane follows the selected container's logs. Events and diagnostics open in separate tabs.

## Build and run

Use Blood **0.0.27** from the [official release](https://github.com/anomalyco/blood/releases/tag/v0.0.27), a trusted `kubectl` on PATH and a working kubeconfig. The lockfile pins the Blood terminal dependencies. Run these commands in a terminal from the project directory.

```sh
blood pkg fetch
blood check
blood lint
blood test
blood build
./kubeblood
```

Kubeblood uses the current kubeconfig context and its configured namespace, falling back to `default` when the context has no namespace. Use `./kubeblood kube-system` for a specific namespace or `./kubeblood staging my-context` for an explicit context. Switching inside the app leaves the kubeconfig's current context untouched.

## Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Select a pod, event or picker entry. In the logs pane, scroll one line. |
| Enter | Open a pod and follow logs. Press again to cycle regular and init containers. |
| Tab / Shift+Tab | Switch focus between pods and logs. |
| c / m | Show CPU or memory. |
| e / Shift+e / Ctrl+e | Watch events for the selected pod, current namespace or cluster. |
| ← / → or Alt+1…9 | Switch tabs. Pods and Debug occupy the first two tabs. |
| Ctrl+z / Esc | Close an event tab or return to Pods. Esc also cancels a picker. |
| Mouse wheel / PgUp / PgDn / End | Browse the retained log tail or resume following. |
| n / l / Ctrl+l | Open the centered namespace or context picker. Type to filter, then press Enter. |
| r | Open an interactive `/bin/sh` in the selected container. Type `exit` or press Ctrl+Z to return. |
| q / Ctrl+q | Quit. In a picker, plain q is search text. |

The dashboard stays visible while a new namespace loads. A failed switch keeps the current namespace open. Kubeblood uses the terminal background and adapts its accent colors to reported light and dark themes.

The initial pod list loads before the first metrics request. A pod watch triggers a fresh list on changes. If watch access is denied, the client polls every 15 seconds. The resources pane displays CPU in millicores or memory in MiB, plus the latest Kubernetes quantity and sample age. Kubeblood collects up to 40 distinct samples for each container while the namespace is open, including before you select a pod. The chart starts with the second distinct sample. Metrics refresh every 15 seconds. Missing data appears as unavailable or a dash.

The logs pane requests the latest 200 lines, follows new output and keeps up to 500 lines. Lines over 16 KiB are truncated. Pending containers start following when they become available. Enter restarts a stopped stream. A pod replacement invalidates the old selection. The app checks pod identity again before launching a shell.

## Cluster access

The app uses `kubectl` for authentication, TLS and streaming. It reads namespaced pod inventory and the [Pod Metrics API](https://kubernetes.io/docs/reference/external-api/metrics.v1beta1/). A Metrics API provider such as Metrics Server is needed for CPU and memory. The app requires no additional monitoring deployment.

| Feature | Permissions |
| --- | --- |
| Inventory | list pods, watch pods for live updates |
| Metrics | list pods in metrics.k8s.io |
| Logs | get pods and pods/log |
| Events | list and watch events at the requested scope. Cluster events require cluster-wide access. |
| Namespace picker | list namespaces or OpenShift projects. If listing is forbidden, type a namespace directly. |
| Shell | get pods and access pods/exec, typically create or get depending on transport |

## Verification and limits

Run `node tests/terminal.cjs` after building. The test needs Node.js, Python 3 and kubectl with WebSocket exec support. It creates a temporary kubeconfig and a loopback API, then drives the executable in a pseudo-terminal. The fixture covers live logs, container switching, event scopes, filtering, shell handoff and cleanup. It uses no cluster credentials.

The terminal client uses the Pod Metrics API, which provides CPU and memory only. Network and filesystem shortcuts explain that limitation. Event details show the selected event's fields and message. The shell runs inside the TUI with a dedicated pseudo-terminal. The dashboard keeps following logs while the shell is open. The Debug tab displays local counters and metrics request status. See [the implementation plan](PLAN.md) for design and remaining validation.
