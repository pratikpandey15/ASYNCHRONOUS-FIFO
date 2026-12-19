# ASYNCHRONOUS-FIFO

A parameterized, synthesizable dual-clock Asynchronous FIFO written in SystemVerilog-2012 with reflected Gray-code pointer crossing, two-stage CDC synchronizers, async-assert / sync-deassert reset bridges, overflow/underflow protection, conservative occupancy monitoring, and a self-checking 18-scenario verification suite.

## What is an Asynchronous FIFO?
An asynchronous FIFO (First-In, First-Out) safely transfers ordered data words between a write clock domain (`wr_clk`) and an independent, unrelated read clock domain (`rd_clk`) without dropping, duplicating, or corrupting data.

### Synchronous vs. Asynchronous FIFO
| Property | Synchronous FIFO | Asynchronous FIFO |
|---|---|---|
| Clocks | Single shared clock | Independent `wr_clk` and `rd_clk` |
| Pointer Crossing | Direct binary comparison | Gray code + 2-stage synchronizers |
| Full / Empty Timing | Exact cycle-accurate | Conservative (safe lag across CDC) |
| Reset | Single synchronous/async reset | Per-domain async-assert / sync-deassert |

## Block Diagram
```
    wr_clk domain                     CDC Boundary                     rd_clk domain
+------------------------+                                     +------------------------+
| wr_en, wr_data         |                                     | rd_en, rd_data         |
| wbin -> bin_to_gray -> |==== wgray ===>[2-FF Sync]==>rq2_w==>| -> gray_to_bin -> count|
| mem[waddr] <= wr_data  |                                     | rd_data <= mem[raddr]  |
| full / almost_full     |<== wq2_r <==[2-FF Sync]<====rgray===| <- bin_to_gray <- rbin |
| wr_overflow, wr_count  |                                     | empty, rd_underflow    |
+------------------------+                                     +------------------------+
```

## Key Equations
- **Binary to Gray:** `G = (B >> 1) ^ B`
- **Gray to Binary:** `B[MSB] = G[MSB]`, `B[i] = B[i+1] ^ G[i]`
- **Full (Write Domain):** `wgray_next == {~wq2_rgray[PTR_W-1:PTR_W-2], wq2_rgray[PTR_W-3:0]}`
- **Empty (Read Domain):** `rgray_next == rq2_wgray`
- **Occupancy:** `wr_count_next = wbin_next - wq2_rbin`, `rd_count_next = rq2_wbin - rbin_next`

## Repository Structure
```
ASYNCHRONOUS-FIFO/
├── rtl/
│   ├── async_fifo.sv         # Top-level dual-clock FIFO
│   ├── gray_code.sv          # bin_to_gray and gray_to_bin modules
│   ├── synchronizer.sv       # Parameterized 2-stage CDC synchronizer
│   └── reset_sync.sv         # Async-assert, sync-deassert reset bridge
├── testbench/
│   ├── async_fifo_tb.sv      # 18-scenario self-checking testbench
│   └── scoreboard.sv         # Reference queue scoreboard
├── simulation/
│   ├── run_simulation.sh     # Linux/macOS Icarus Verilog script
│   └── run_simulation.bat    # Windows Icarus Verilog script
├── synthesis/
│   └── synthesis.ys          # Yosys generic synthesis & stats script
├── docs/
│   ├── architecture.md
│   ├── clock_domain_crossing.md
│   └── verification.md
├── waveforms/
├── .gitignore
├── LICENSE
└── README.md
```

## Simulation & Synthesis Commands
```bash
# 1. Simulate with Icarus Verilog and generate waveforms/async_fifo.vcd
bash simulation/run_simulation.sh

# 2. View waveforms in GTKWave
gtkwave waveforms/async_fifo.vcd

# 3. Run generic synthesis check with Yosys
yosys -s synthesis/synthesis.ys
```

## Verification & Synthesis Status
- **EDA tools unavailable in authoring container:** Icarus Verilog, GTKWave, and Yosys are not installed in the container environment, so external simulation logs and Yosys cell counts are **not fabricated** here. Run the commands above locally to produce tool-verified logs and screenshots.

## Limitations & Future Improvements
- Requires power-of-two `FIFO_DEPTH >= 4`.
- Non-FWFT registered read output adds 1 `rd_clk` latency after `rd_en` is sampled high.
- Memory array inference depends on target FPGA vendor toolchains; add vendor XDC timing constraints (`set_max_delay -datapath_only`) before hardware implementation.
- Future enhancements: formal SVA assertions, optional First-Word Fall-Through (FWFT) mode, and automated regression sweeps across clock phase offsets.
