# Kubeblood

A keyboard-driven Kubernetes terminal console written in [Blood](https://github.com/anomalyco/blood), inspired by [Kubebox](https://github.com/astefanutti/kubebox). The upper panes show pods and container resources. The lower pane follows the selected container's logs or shows pod events.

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

The default is the current kubeconfig context and the `default` namespace. Use `./kubeblood kube-system` for a specific namespace or `./kubeblood staging my-context` for an explicit context. Switching inside the app leaves the kubeconfig's current context untouched.

## Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Select a pod |
| Enter | Open the pod and follow logs. Press again to cycle containers. |
| c / m | Show CPU or memory |
| e | Show a snapshot of events for the selected pod. Enter returns to logs. |
| PgUp / PgDn / End | Browse the retained log tail or resume following |
| n / l | Choose namespace or kubeconfig context. Esc cancels. |
| r | Open an interactive `/bin/sh` in the opened container. Exit the shell to return. |
| q | Quit |

The log viewer requests the latest 200 lines, follows new output and retains up to 500 lines. Enter restarts a stopped stream. The resources pane displays the latest Kubernetes quantity and a relative sparkline of up to 20 distinct samples for the opened container. Inventory and metrics refresh every 15 seconds after the last refresh completes. Missing data appears as unavailable or a dash.

## Cluster access

The app uses `kubectl` for authentication, TLS and streaming. It reads namespaced pod inventory and the [Pod Metrics API](https://kubernetes.io/docs/reference/external-api/metrics.v1beta1/). A Metrics API provider such as Metrics Server is needed for CPU and memory. The app requires no additional monitoring deployment.

| Feature | Permissions |
| --- | --- |
| Inventory | list pods |
| Metrics | list pods in metrics.k8s.io |
| Logs | get pods and pods/log |
| Events | list events |
| Namespace picker | list namespaces |
| Shell | get pods and access pods/exec, typically create or get depending on transport |

## Status

Early prototype tested on macOS ARM64 with kubectl v1.38.0 and a local API fixture. Blood is pre-alpha. The shell path has been tested through a rejected exec upgrade and terminal recovery. Successful interactive exec, Linux, large clusters and live-cluster behavior need validation. See [the implementation plan](PLAN.md) for the remaining work.
