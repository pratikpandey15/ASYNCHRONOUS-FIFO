# Async FIFO Studio & `ASYNCHRONOUS-FIFO` RTL Project

An interactive **Asynchronous FIFO RTL & Clock-Domain Crossing (CDC) Workbench** paired with a complete, downloadable, synthesizable **SystemVerilog-2012** `ASYNCHRONOUS-FIFO` repository.

## What's Included

1. **Interactive Web Workbench (`src/`)**
   - **Dual-Clock Simulator**: Cycle-accurate event-driven simulation matching `ASYNCHRONOUS-FIFO/rtl/async_fifo.sv` with independent `wr_clk` / `rd_clk` frequencies, phase offset, async-assert / 2-FF sync-deassert reset bridges, live dual-domain block diagram, memory array viewer, and event log.
   - **Timing Waveform Viewer**: GTKWave-style dark timing diagram supporting zoom, cursor inspection, hex/binary pointer radix toggle, compact or full 19-signal views, and IEEE 1364 **`.vcd` export**.
   - **18-Scenario Verification Suite**: Self-checking scoreboard executing all 18 scenarios live in the browser (`Reset`, single/burst read & write, full/empty boundaries, overflow/underflow blocking, simultaneous R/W, unrelated clock ratios, LFSR randomized traffic, back-to-back wrap-around bursts, mid-operation reset, and multi-config parameter sweeps).
   - **CDC & Architecture Explorer**: Interactive bit-skew comparison (Binary vs. reflected Gray code), two-MSB inversion full-check proof table, and analytical register/memory/LUT estimator.
   - **Repository Browser & Exporter**: Inspect, copy, save individual files, or download the full `ASYNCHRONOUS-FIFO.zip` archive directly from the header.
   - **Engineering Review & Rubric**: Honest 100-point rubric breakdown, local EDA next steps, and RTL/CDC interview Q&A.

2. **Synthesizable SystemVerilog Repository (`ASYNCHRONOUS-FIFO/`)**
   See [`ASYNCHRONOUS-FIFO/README.md`](ASYNCHRONOUS-FIFO/README.md) for the standalone hardware project README.

```text
.
├── ASYNCHRONOUS-FIFO/          # Standalone downloadable RTL repository
│   ├── rtl/
│   │   ├── async_fifo.sv       # Top-level parameterized dual-clock FIFO
│   │   ├── gray_code.sv        # bin_to_gray & gray_to_bin modules
│   │   ├── synchronizer.sv     # Parameterized 2-FF CDC synchronizer
│   │   └── reset_sync.sv       # Async-assert, sync-deassert reset bridge
│   ├── testbench/
│   │   ├── async_fifo_tb.sv    # 18-scenario self-checking testbench
│   │   └── scoreboard.sv       # Reference queue scoreboard
│   ├── simulation/
│   │   ├── run_simulation.sh   # Linux/macOS Icarus Verilog script
│   │   └── run_simulation.bat  # Windows Icarus Verilog script
│   ├── synthesis/
│   │   └── synthesis.ys        # Yosys generic synthesis & stats script
│   ├── docs/
│   │   ├── architecture.md
│   │   ├── clock_domain_crossing.md
│   │   └── verification.md
│   ├── waveforms/              # Target directory for generated .vcd files
│   ├── .gitignore
│   ├── LICENSE
│   └── README.md
└── src/                        # React + Vite + TypeScript interactive studio
    ├── sim/
    │   ├── asyncFifoSim.ts     # Dual-clock simulation engine & VCD exporter
    │   └── verificationSuite.ts # 18-scenario automated scoreboard runner
    ├── data/
    │   └── repoFiles.ts        # Raw imports bundled from ASYNCHRONOUS-FIFO/
    ├── components/
    │   ├── SimulatorView.tsx
    │   ├── FifoBlockDiagram.tsx
    │   ├── WaveformViewer.tsx
    │   ├── VerificationView.tsx
    │   ├── ArchitectureView.tsx
    │   ├── RepositoryView.tsx
    │   └── ReviewView.tsx
    └── App.tsx
```

## Key RTL Design Highlights

- **Parameters**: `DATA_WIDTH` (default `8`), `FIFO_DEPTH` (power of 2, `>= 4`, default `16`), `ALMOST_FULL_MARGIN`, `ALMOST_EMPTY_MARGIN`, `SYNC_STAGES` (`>= 2`), and `USE_RESET_SYNC`.
- **CDC Safety**: Multi-bit pointers are converted to reflected Gray code (`G = (B >> 1) ^ B`) before crossing domains through dedicated 2-stage flip-flop synchronizers (`ASYNC_REG = "TRUE"`).
- **Full / Empty Detection**:
  - **Full (`wr_clk`)**: `wgray_next == {~wq2_rgray[PTR_WIDTH-1:PTR_WIDTH-2], wq2_rgray[PTR_WIDTH-3:0]}`
  - **Empty (`rd_clk`)**: `rgray_next == rq2_wgray`
- **Reset Strategy**: Asynchronous assertion with 2-FF synchronous deassertion in each independent clock domain.
- **Memory & Latency**: Unreset dual-clock array `mem[0:FIFO_DEPTH-1]` to preserve FPGA BRAM/LUTRAM inference, with registered synchronous read output (`1 rd_clk` cycle latency).

## Running the Web Workbench

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Running RTL Simulation & Synthesis Locally

External EDA tools (`iverilog`, `vvp`, `gtkwave`, `yosys`) are **not** bundled inside the browser app container, so no external EDA logs are fabricated. Run them locally inside `ASYNCHRONOUS-FIFO/`:

```bash
cd ASYNCHRONOUS-FIFO

# Simulate with Icarus Verilog and generate waveforms/async_fifo.vcd
bash simulation/run_simulation.sh

# Inspect waveforms in GTKWave
gtkwave waveforms/async_fifo.vcd

# Run generic synthesis & resource stats with Yosys
yosys -s synthesis/synthesis.ys
```

## License

MIT — see [`ASYNCHRONOUS-FIFO/LICENSE`](ASYNCHRONOUS-FIFO/LICENSE).
