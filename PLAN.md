# Kubeblood implementation plan

**Goal** — a small keyboard-driven terminal console in Blood. Preserve the Kubebox workflow of choosing a namespace, selecting a pod and inspecting a container. Start with macOS ARM64 and Linux. Pin Blood 0.0.27 and verify upgrades against the same tests.

## Scope and dependencies

Use a trusted local kubectl and kubeconfig. Delegate TLS, credential refresh and Kubernetes protocol handling to kubectl. Use the current or named context and its configured namespace unless the user supplies a namespace. Fall back to `default` when unset. No cluster installation is required by Kubeblood.

| View | Source | Minimum namespace permissions |
| --- | --- | --- |
| Pods and containers | Core v1 pods | list pods |
| CPU and memory | GET /apis/metrics.k8s.io/v1beta1/namespaces/{namespace}/pods | list pods in metrics.k8s.io |
| Live updates | Pod watch with relist on expired resource version | watch pods |
| Logs | Pod log subresource | get pods and pods/log |
| Events | Pod UID, namespace or cluster event streams | list and watch events at the requested scope |
| Shell | Interactive kubectl exec | get pods and get or create pods/exec |

Inventory requires list pods. Metrics access is optional. Use the [PodMetrics schema](https://kubernetes.io/docs/reference/external-api/metrics.v1beta1/) for the timestamp, window and per-container usage. CPU is averaged over the window. Memory is the working set. Retain the original Kubernetes quantities until chart normalization is tested. Missing samples display as unavailable. Network, filesystem, node and pre-session history are outside scope.

## Design

- **Cluster adapter** owns process invocation. Pass arguments directly, never through a shell. Validate namespace before constructing the URL. Pin context for each session. Bound child lifetime, cap streamed output and avoid logging credentials or raw process errors.
- **Model** decodes only relevant fields. Index samples by pod and container within the active namespace. Use pod UID for selection and history. On replacement, discard old samples and reject measurements predating the new pod. Preserve missing data separately from a measured zero.
- **Session** owns selection and resource lifetimes. Tag requests with a session generation. Cancel obsolete streams and ignore late completions on context, namespace or selection changes. Isolate metrics errors from inventory and logs.
- **Terminal** renders the latest model on one thread. Keep input responsive during slow requests. Sanitize untrusted log and event text before display. Restore terminal flags on normal exit, interruption and child errors.

## Delivery sequence

1. **Inventory and monitoring** — the initial pod list uses the kubeconfig namespace. A worker watches the last resource version and coalesces changes into a fresh list. When the watch stops, it relists before retrying. A separate worker fetches Pod Metrics every 15 seconds. Each list or metrics response is capped at 32 MiB. The UI joins samples by pod and container, checks identity and rejects measurements predating pod creation. It retains up to 40 distinct samples per container during each namespace session.
2. **Terminal interaction** — the UI owns selection and per-session state. One-slot command channels retain the newest selection. A bounded message queue carries worker results. Separate generations isolate log and event streams. Closing a session closes channels, aborts active streaming processes and joins the workers. Picker cancellation and shell return preserve the active log stream. A namespace switch keeps the same terminal host open and replaces the inventory only after a successful read.
3. **Kubebox workflow** — keyboard navigation, namespace and context search, pod age and status, regular and init containers, log following and scrolling, event tabs, local diagnostics and interactive shell handoff. An embedded pseudo-terminal and VT emulator own shell input and output while the dashboard remains active. Event detail displays the selected row and message.
4. **Verification** — run Blood checks and the isolated terminal fixture on every change. Validate against a disposable cluster with and without Metrics Server, expired credentials, restricted RBAC, pod replacement and a successful interactive shell. Compare startup, peak RSS and p95 input-to-render latency under log load against Kubebox on the same fixtures.

## Release criteria

Verify missing metrics never appear as zero, a slow provider cannot freeze navigation, no stale result crosses a context switch, and repeated switching leaves no orphan processes. Target p95 input-to-render below 50 ms during a sustained log stream. Record hardware, cluster size, sample count and tool versions alongside results.
