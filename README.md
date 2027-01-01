# kb

A small Kubernetes terminal console. Pods on top, logs below, an `exec`
shell when you need one. Written in [Blood](https://github.com/anomalyco/blood).

## Why

I was a fan of [kubebox](https://github.com/astefanutti/kubebox) long before
k9s existed. It was simple, fast, and did the few things I actually needed
day to day. Then it stopped being maintained, and I couldn't use it anymore.

Rather than move on to something else, I rewrote the same idea in Blood.
kb is that rewrite — not a fork, just the same tool I always wanted, still
around.

## Install

Homebrew (macOS and Linux):

```sh
brew install hsarena/tap/kb
```

Or grab a binary for your platform from the
[releases page](https://github.com/hsarena/kubeblood/releases), or build
from source (below).

## Build from source

Needs Blood **0.0.27**, `kubectl` on your PATH, and a working kubeconfig.

```sh
make        # builds ./kb
./kb        # current context + namespace from your kubeconfig
./kb kube-system            # specific namespace
./kb staging my-context     # specific namespace and context
```

Switching namespace or context inside the app never touches your
kubeconfig file.

## Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Select a pod, event, or picker entry. In the logs pane, scroll one line. |
| Enter | Open a pod and follow its logs. Again to cycle containers. |
| Tab / Shift+Tab | Move focus between pods and logs. |
| c / m | Show CPU or memory in the resources pane. |
| e / Shift+e / Ctrl+e | Events for the pod, the namespace, or the cluster. |
| ← / → or Alt+1…9 | Switch tabs. |
| Ctrl+z / Esc | Close an event tab / jump back to Pods. Esc also cancels a picker. |
| Mouse wheel / PgUp / PgDn / End | Browse the retained log tail, then resume following. |
| n / l / Ctrl+l | Namespace or context picker. Type to filter, Enter to select. |
| r | Open `/bin/sh` in the selected container. Type `exit` or Ctrl+Z to return. |
| q / Ctrl+q | Quit. (In a picker, plain `q` is search text.) |

## Notes

- CPU and memory come from the [Pod Metrics API](https://kubernetes.io/docs/reference/external-api/metrics.v1beta1/)
  (a Metrics Server or equivalent). The dot chart plots the last 40 samples
  per container; the numbers refresh every 15 seconds. If the Metrics API
  is unavailable, the resources pane says so instead of failing.
- Logs follow the selected container (latest 200 lines, up to 500 kept).
- The shell runs inside the TUI on its own pseudo-terminal, and the app
  verifies the pod identity again right before launching it.
- Access is through `kubectl`, so whatever kubeconfig and permissions you
  already have are what kb uses. It needs: list/watch pods, list pod
  metrics, get pods/log, list/watch events, and pods/exec for the shell.

## Development

```sh
make check   # blood pkg fetch, check, lint, test
make test    # build kb, unit tests, terminal integration test (no cluster needed)
```

The integration test drives kb in a pseudo-terminal against a loopback
fake API — no cluster credentials involved.
