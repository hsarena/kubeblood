## Batatui v0.1.1 — Steady scrolling and reliable exit codes 🦇

Two fixes for log viewers and scripts that save terminal output.

- **Lists keep their scroll position.** With `scroll_padding` set and no row selected, a list used to creep toward the top on every redraw. It now stays at the offset you set. Thanks to [@sxnzs](https://github.com/sxnzs) for [#6](https://github.com/orhun/batatui/pull/6).
- **The CLI exits with status 1 when terminal I/O fails.** Scripts saving `--plain` or `--cells` output can now detect failed writes, including a full disk. The tracing demo also reports failure if it can’t write `tracing.log`. Thanks to [@drj613](https://github.com/drj613) for [the report](https://github.com/orhun/batatui/issues/3) and [@johnstryder](https://github.com/johnstryder) for [#4](https://github.com/orhun/batatui/pull/4).

### Known issues

- A pause during bracketed paste can turn pasted text into keystrokes, including Enter or `q` ([#2](https://github.com/orhun/batatui/issues/2)).
- Blood 0.0.26 can reject Batatui as a fetched Git dependency ([#8](https://github.com/orhun/batatui/issues/8)). For now, [use a shared workspace](https://github.com/orhun/batatui/blob/v0.1.1/CONTRIBUTING.md#use-it-in-your-own-blood-package).

[Full changelog](https://github.com/orhun/batatui/compare/v0.1.0...v0.1.1)

## Batatui v0.1.0 — First Blood 🩸

Meet Batatui, a [Blood](https://github.com/anomalyco/blood) library for cooking up terminal user interfaces. 🦇

I ported [Ratatui v0.30.2](https://github.com/ratatui/ratatui/releases/tag/ratatui-v0.30.2) to Blood to see what we could bring back to Rust. Running the same examples in both languages gives us a way to spot bugs, test optimizations and check that the output still matches.

This first experimental release includes **17 widget examples and 32 demo apps**. In `demo2`, the Count serves blood pudding and reads his mail at Bran Castle. The forecast for Transylvania gives a 100% chance of bats.

![Batatui demo2](https://raw.githubusercontent.com/orhun/batatui/v0.1.0/examples/demo2.gif)

### How fast is it?

On December 23, 2026, I retested Batatui against Ratatui v0.30.2 and the latest commits on [Ratatui main](https://github.com/ratatui/ratatui/commit/ea8c581afb6cbba96b728367833cdd1f9d73cc85) and [Crossterm master](https://github.com/crossterm-rs/crossterm/commit/c3bf41d983f8b69a74d1402f1b01ead1b0261923). Each figure is the median of five runs on the same Linux machine.

| Benchmark | Batatui | Ratatui v0.30.2 | Ratatui main + Crossterm master |
|---|---:|---:|---:|
| Clean dev build | 3.01 s | 10.01 s | 10.36 s |
| Clean release build | 4.78 s | 11.95 s | 13.86 s |
| One-line dev rebuild | 377 ms | 266 ms | 279 ms |
| No-op dev build | 12 ms | 81 ms | 78 ms |

I rendered six widgets at 80×24 and 120×40, plus blank and single-label controls. **All 5,120 headless frames matched Ratatui v0.30.2** in each pass. Rust drew 9 of the 12 widget cases faster.

On Ratatui main, **3,520 of 5,120 frames matched**. Block borders, table columns and a chart label moved. Of the seven widget cases that still matched exactly, Batatui drew six faster.

**What about Crossterm?** I timed ANSI output separately. With Ratatui main held fixed, switching from Crossterm 0.29.0 to master cut median draw time by 1.1–3.9% across six tests. The full draw still took longer than on Ratatui v0.30.2. These tests write to memory, so terminal display time is excluded.

[Full benchmark report and reproduction steps](https://github.com/orhun/batatui/blob/v0.1.0/REPORT.md)

### Try it

Run from the project root with Blood 0.0.19 and a UTF-8 terminal.

```sh
blood run             # Widget gallery
blood run -- apps     # App gallery
blood run -- app demo2
```

Hold the garlic. 🧄
