# Kubeblood implementation plan

**Goal** — a small keyboard-driven terminal console in Blood. Preserve the Kubebox workflow of choosing a namespace, selecting a pod and inspecting a container. Start with macOS ARM64 and Linux. Pin Blood 0.0.27 and verify upgrades against the same tests.

## Scope and dependencies

Use a trusted local kubectl and kubeconfig. Delegate TLS, credential refresh and Kubernetes protocol handling to kubectl. Use the current context or a named context and an explicit namespace (default `default`). No cluster installation is required by Kubeblood.

| View | Source | Minimum namespace permissions |
| --- | --- | --- |
| Pods and containers | Core v1 pods | list pods |
| CPU and memory | GET /apis/metrics.k8s.io/v1beta1/namespaces/{namespace}/pods | list pods in metrics.k8s.io |
| Live updates | Pod watch with relist on expired resource version | watch pods |
| Logs | Pod log subresource | get pods and pods/log |
| Events | Core v1 events filtered by involved object UID | list events |
| Shell | Interactive kubectl exec | get pods and get or create pods/exec |

Inventory requires list pods. Metrics access is optional. Use the [PodMetrics schema](https://kubernetes.io/docs/reference/external-api/metrics.v1beta1/) for the timestamp, window and per-container usage. CPU is averaged over the window. Memory is the working set. Retain the original Kubernetes quantities until chart normalization is tested. Missing samples display as unavailable. Network, filesystem, node and pre-session history are outside scope.

## Design

- **Cluster adapter** owns process invocation. Pass arguments directly, never through a shell. Validate namespace before constructing the URL. Pin context for each session. Bound child lifetime, cap streamed output and avoid logging credentials or raw process errors.
- **Model** decodes only relevant fields. Index samples by pod and container within the active namespace. Use pod UID for selection and history. On replacement, discard old samples and reject measurements predating the new pod. Preserve missing data separately from a measured zero.
- **Session** owns selection and resource lifetimes. Tag requests with a session generation. Cancel obsolete streams and ignore late completions on context, namespace or selection changes. Isolate metrics errors from inventory and logs.
- **Terminal** renders the latest model on one thread. Keep input responsive during slow requests. Sanitize untrusted log and event text before display. Restore terminal flags on normal exit, interruption and child errors.

## Delivery sequence

1. **Implemented** — Blood TUI with context and namespace pickers, pod selection, container cycling, live logs, pod events, CPU and memory sparklines and shell handoff. A loopback fixture exercises real kubectl and terminal input. The first release uses polling and a bounded log tail.
2. **Harden access and streaming** — verify a disposable cluster with and without Metrics Server, restricted RBAC, kubeconfig credential refresh and short-lived pods. Test a successful interactive shell, resize, denied exec and terminal restoration. Add bounded retries and reconnect with log deduplication. Recheck pod identity and reject samples predating a replacement.
3. **Match more of Kubebox** — implement namespace and cluster event screens, keyboard focus switching, tab navigation, pod age, namespace filtering and a debug screen. Preserve the active selection and restore live logs after shell or picker return. Validate shortcuts against the upstream terminal application.
4. **Improve live updates** — use a pod watch with bounded reconnect and relist on expired resource versions. Keep one metrics request in flight. Add visible sample age, missing intervals and more complete quantity handling. Bound all subprocess output, including inventory, before parsing.
5. **Release** — run check, lint, test and build on macOS and Linux. Compare startup, peak RSS and p95 input-to-render latency under log load against Kubebox on the same fixtures. Publish performance claims after measurement.

## Release criteria

Verify missing metrics never appear as zero, a slow provider cannot freeze navigation, no stale result crosses a context switch, and repeated switching leaves no orphan processes. Target p95 input-to-render below 50 ms during a sustained log stream. Record hardware, cluster size, sample count and tool versions alongside results.
