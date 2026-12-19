# Clock Domain Crossing (CDC) Design Notes

## Why Binary Pointers Cannot Cross Clock Domains
Suppose a 4-bit binary pointer increments from `0111` (7) to `1000` (8). All 4 bits toggle simultaneously. If the destination clock edge samples the bus during the transition window, routing skew causes different bits to resolve to old vs. new values, yielding spurious addresses such as `1111` (15) or `0000` (0). A two-stage synchronizer cannot fix this — it only resolves metastability on each individual flip-flop, not multi-bit coherency.

## Reflected Binary Gray Code
Gray code ensures consecutive states differ by exactly one bit (`G = (B >> 1) ^ B`). During any clock edge crossing:
- Either the single transitioning bit resolves to the **old** value (safe: destination sees previous valid pointer), or
- It resolves to the **new** value (safe: destination sees current valid pointer).

No intermediate bogus pointer value can ever be sampled.

## Full & Empty Comparison Equations

### Empty Detection (Read Clock Domain)
```systemverilog
rempty_val = (rgray_next == rq2_wgray);
```
Both pointers are empty when identical (including the wrap bit). Because `rq2_wgray` is delayed by 2 `rd_clk` stages, `empty` can stay high conservatively after a write, but never deasserts before valid data is present in `mem`.

### Full Detection (Write Clock Domain)
```systemverilog
wfull_val = (wgray_next == {~wq2_rgray[PTR_WIDTH-1:PTR_WIDTH-2],
                             wq2_rgray[PTR_WIDTH-3:0]});
```
**Why invert the TWO most significant bits?**
In binary, full occurs when the MSB wrap bits differ and all lower bits match. However, reflected Gray code folds symmetrically around the midpoint of the address space (`FIFO_DEPTH`). Adding `FIFO_DEPTH` in binary inverts the MSB, which under `G = (B >> 1) ^ B` flips **both** `G[PTR_WIDTH-1]` and `G[PTR_WIDTH-2]` while leaving every lower bit `G[PTR_WIDTH-3:0]` identical!

Example (`FIFO_DEPTH = 8`, `PTR_WIDTH = 4`):
- `rbin = 0011` (3) → `rgray = 0010`
- `wbin = 1011` (11) → `wgray = 1110`
- Compare `{~00, 10} = 1110 == wgray` → **Full!**

## Reset Strategy
Each clock domain instantiates `reset_sync` (async-assert, sync-deassert):
- **Assertion:** Pulling `wr_rst_n` or `rd_rst_n` low immediately clears both reset bridge FFs and all pointers/flags asynchronously.
- **Deassertion:** Releasing reset shifts `1'b1` through two flip-flops clocked by the local domain clock, eliminating recovery/removal metastability.
- **Requirement:** Keep reset asserted long enough for both clocks to observe it, and allow ≥ 2 clock edges after release before issuing `wr_en` or `rd_en`.

## Safe Assumptions & Constraints
- Source pointers change by at most ±1 per source clock edge (guaranteed by FIFO increment gating).
- Synchronizer flip-flops should receive `ASYNC_REG` placement constraints and `set_max_delay -datapath_only` constraints bounded to `< 1` source clock period in physical implementation so two pointer transitions cannot bunch together inside the synchronizer window.
- `wr_count` and `rd_count` are conservative local snapshots derived via `gray_to_bin` — they never glitch and never cause overflow or underflow, though they lag the remote domain by 2–3 destination clock cycles.
