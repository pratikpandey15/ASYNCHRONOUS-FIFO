# Asynchronous FIFO Architecture

## Overview
This design implements a parameterized dual-clock asynchronous FIFO based on the classic Clifford E. Cummings architecture using reflected binary Gray-code pointers and two-stage flip-flop synchronizers.

## Module Hierarchy

```
async_fifo
├── u_wr_rst_sync     (reset_sync, STAGES=2)    — Write-domain reset bridge
├── u_rd_rst_sync     (reset_sync, STAGES=2)    — Read-domain reset bridge
├── u_wbin2gray       (bin_to_gray, PTR_WIDTH)  — Next write pointer encoding
├── u_rbin2gray       (bin_to_gray, PTR_WIDTH)  — Next read pointer encoding
├── u_sync_r2w        (synchronizer, 2-FF)      — rgray -> wr_clk domain
├── u_sync_w2r        (synchronizer, 2-FF)      — wgray -> rd_clk domain
├── u_rgray2bin_wr    (gray_to_bin, PTR_WIDTH)  — Local wr_count calculation
├── u_wgray2bin_rd    (gray_to_bin, PTR_WIDTH)  — Local rd_count calculation
└── mem[0:DEPTH-1]    (dual-clock RAM)          — Unreset storage for BRAM/LUTRAM
```

## Parameters & Restrictions

| Parameter | Default | Constraint | Rationale |
|---|---:|---|---|
| `DATA_WIDTH` | `8` | `>= 1` | Word width in bits |
| `FIFO_DEPTH` | `16` | Power of 2, `>= 4` | Ensures reflected Gray continuity across wrap-around and valid `[PTR_WIDTH-3:0]` slice for full detection |
| `ALMOST_FULL_MARGIN` | `2` | `0 <= margin < FIFO_DEPTH` | Asserts `almost_full` when free slots `<= margin` |
| `ALMOST_EMPTY_MARGIN` | `2` | `0 <= margin < FIFO_DEPTH` | Asserts `almost_empty` when words remaining `<= margin` |
| `SYNC_STAGES` | `2` | `>= 2` | Number of flip-flop stages per CDC synchronizer |
| `USE_RESET_SYNC` | `1'b1` | `0` or `1` | Enables internal async-assert / sync-deassert reset bridges |

## Derived Widths
- `ADDR_WIDTH = $clog2(FIFO_DEPTH)` — indexes memory array `0 .. FIFO_DEPTH - 1`.
- `PTR_WIDTH  = ADDR_WIDTH + 1` — adds 1 wrap-around bit to distinguish full (`wbin - rbin == FIFO_DEPTH`) from empty (`wbin == rbin`).

## Read Latency & Memory Behavior
- **Registered synchronous read:** When `rd_en && !empty` is sampled high on `posedge rd_clk`, `rd_data` updates to `mem[rbin[ADDR_WIDTH-1:0]]` on that rising edge (1 `rd_clk` cycle latency from asserting `rd_en` to valid data on `rd_data`).
- **Write-to-read visibility latency:** After a word is written on `posedge wr_clk`, `wgray` updates and traverses two `rd_clk` flip-flop stages (`rq1_wptr` → `rq2_wptr`) plus one cycle for registered `empty` deassertion (typically 2–3 `rd_clk` cycles).
- **Dual-clock storage:** `mem` intentionally omits reset so FPGA synthesis tools can infer true simple dual-port BRAM or distributed LUTRAM rather than discrete flip-flops with reset muxes.
