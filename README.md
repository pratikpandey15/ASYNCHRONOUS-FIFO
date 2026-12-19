<h1 align="center">Asynchronous FIFO: RTL Design & Clock-Domain Crossing Workbench</h1>

<p align="center">
  <strong>A parameterized dual-clock FIFO in SystemVerilog with Gray-coded pointers, 2-FF synchronizers, and an interactive browser-based workbench</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HDL-SystemVerilog--2012-0077B6?style=for-the-badge" alt="SystemVerilog-2012" />
  <img src="https://img.shields.io/badge/Simulation-Icarus%20Verilog-00B4D8?style=for-the-badge" alt="Icarus Verilog" />
  <img src="https://img.shields.io/badge/Waveforms-GTKWave-FF9E00?style=for-the-badge" alt="GTKWave" />
  <img src="https://img.shields.io/badge/Synthesis-Yosys-7209B7?style=for-the-badge" alt="Yosys" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License" />
</p>

<p align="center">
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-clock-domain-crossing">CDC</a> •
  <a href="#-verification">Verification</a> •
  <a href="#-web-workbench">Web Workbench</a> •
  <a href="#-roadmap">Roadmap</a>
</p>

---

## 📌 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Parameters](#-parameters)
- [Architecture](#-architecture)
- [Interface](#-interface)
- [Clock-Domain Crossing](#-clock-domain-crossing)
- [Full and Empty Logic](#-full-and-empty-logic)
- [Reset Strategy](#-reset-strategy)
- [Repository Structure](#-repository-structure)
- [Quick Start](#-quick-start)
- [Verification](#-verification)
- [Waveform Analysis](#-waveform-analysis)
- [Synthesis](#-synthesis)
- [Web Workbench](#-web-workbench)
- [Limitations](#-limitations)
- [Roadmap](#-roadmap)
- [Tools & Technologies](#-tools--technologies)
- [License](#-license)

---

## 🔍 Overview

This project implements an **asynchronous FIFO** that safely transfers data between two unrelated clock domains, `wr_clk` and `rd_clk`. Read and write pointers are kept in Gray code so that only one bit changes per increment. Each pointer is passed through a 2-flip-flop synchronizer before the opposite domain compares it, which keeps the full and empty flags free of multi-bit metastability hazards.

The repository includes the synthesizable RTL, a 18-scenario self-checking testbench, and a browser-based workbench that simulates the same logic cycle by cycle and exports `.vcd` waveforms.

---

## ✨ Features

- **Dual independent clocks**: `wr_clk` and `rd_clk` can run at any frequency and phase
- **Gray-coded pointers**: binary-to-Gray conversion (`G = (B >> 1) ^ B`) before every crossing
- **2-FF synchronizers**: parameterized depth (`SYNC_STAGES >= 2`), tagged `ASYNC_REG = "TRUE"` for FPGA placement
- **Conservative full and empty flags**: the flags can lag the true FIFO state but never report the wrong state
- **Almost-full and almost-empty flags**: configurable margins (`ALMOST_FULL_MARGIN`, `ALMOST_EMPTY_MARGIN`)
- **Reset bridge**: asynchronous assertion, synchronous deassertion in each clock domain
- **Overflow and underflow protection**: writes are blocked when full, reads are blocked when empty
- **FPGA-friendly memory**: unreset dual-clock array `mem[0:FIFO_DEPTH-1]` supports BRAM or LUTRAM inference
- **Registered read data**: one `rd_clk` cycle of read latency
- **Interactive workbench**: live simulation, waveform viewer, scenario runner, and `.vcd` export

---

## ⚙️ Parameters

| Parameter | Default | Constraint | Description |
|---|:---:|---|---|
| `DATA_WIDTH` | `8` | `>= 1` | Width of each FIFO entry |
| `FIFO_DEPTH` | `16` | Power of 2, `>= 4` | Number of entries in the memory array |
| `ALMOST_FULL_MARGIN` | Configurable | Within depth | Entries below full at which `almost_full` asserts |
| `ALMOST_EMPTY_MARGIN` | Configurable | Within depth | Entries above empty at which `almost_empty` asserts |
| `SYNC_STAGES` | `2` | `>= 2` | Number of synchronizer flip-flops per crossing |
| `USE_RESET_SYNC` | Configurable | `0` or `1` | Enables the per-domain reset bridge |

Pointer width is `PTR_WIDTH = $clog2(FIFO_DEPTH) + 1`. The extra MSB distinguishes full from empty when the pointers wrap.

---

## 🧱 Architecture

```text
                    ┌──────────────────────────────────────────┐
  wr_clk ──────────►│            Write Domain                  │
  wr_rst_n ────────►│  wptr (binary) ──► Gray ──► wgray        │
  wr_en ───────────►│  full logic  ◄── sync(rgray)             │──► wr_full
  wr_data ─────────►│                                          │──► wr_almost_full
                    └──────────────┬───────────────────────────┘
                                   │ wgray
                                   ▼
                    ┌──────────────────────────────────────────┐
                    │   2-FF synchronizer (rd_clk domain)      │
                    └──────────────┬───────────────────────────┘
                                   │ wq2_wgray
                                   ▼
                    ┌──────────────────────────────────────────┐
                    │            Dual-Port Memory              │
                    │         mem[0 : FIFO_DEPTH-1]            │
                    │  write: wr_clk     read: rd_clk          │
                    └──────────────────────────────────────────┘
                                   ▲
                                   │ rptr (binary) ──► Gray ──► rgray
                    ┌──────────────┴───────────────────────────┐
  rd_clk ──────────►│            Read Domain                   │
  rd_rst_n ────────►│  empty logic ◄── sync(wgray)             │──► rd_empty
  rd_en ───────────►│                                          │──► rd_almost_empty
                    │  registered rd_data                      │──► rd_data
                    └──────────────────────────────────────────┘
                                   ▲
                                   │ rgray
                                   ▼
                    ┌──────────────────────────────────────────┐
                    │   2-FF synchronizer (wr_clk domain)      │──► wq2_rgray
                    └──────────────────────────────────────────┘
```

> The diagram is a simplified view. See [`ASYNCHRONOUS-FIFO/docs/architecture.md`](ASYNCHRONOUS-FIFO/docs/architecture.md) for the full datapath.

---

## 🔌 Interface

| Signal | Direction | Domain | Description |
|---|---|---|---|
| `wr_clk` | Input | Write | Write-side clock |
| `wr_rst_n` | Input | Write | Active-low reset for the write domain |
| `wr_en` | Input | Write | Write request (ignored when `wr_full` is high) |
| `wr_data` | Input | Write | Data to store, `DATA_WIDTH` bits |
| `wr_full` | Output | Write | FIFO is full |
| `wr_almost_full` | Output | Write | Occupancy has reached the almost-full threshold |
| `rd_clk` | Input | Read | Read-side clock |
| `rd_rst_n` | Input | Read | Active-low reset for the read domain |
| `rd_en` | Input | Read | Read request (ignored when `rd_empty` is high) |
| `rd_data` | Output | Read | Registered read data, one `rd_clk` cycle after `rd_en` |
| `rd_empty` | Output | Read | FIFO is empty |
| `rd_almost_empty` | Output | Read | Occupancy has dropped to the almost-empty threshold |

> Port names are the conventional names for this design. Confirm them against [`ASYNCHRONOUS-FIFO/rtl/async_fifo.sv`](ASYNCHRONOUS-FIFO/rtl/async_fifo.sv) before use.

---

## 🔁 Clock-Domain Crossing

Gray code is used because consecutive values differ in exactly one bit. If a synchronizer samples a pointer mid-transition, it captures either the old or the new value, never a mix of bits.

| Binary | Gray | Binary | Gray |
|:---:|:---:|:---:|:---:|
| `000` | `000` | `100` | `110` |
| `001` | `001` | `101` | `111` |
| `010` | `011` | `110` | `101` |
| `011` | `010` | `111` | `100` |

The synchronizer chain is:

- **Write pointer → read domain**: `wgray` is registered in `wr_clk`, then passed through `SYNC_STAGES` flip-flops in `rd_clk`. The result drives the empty logic.
- **Read pointer → write domain**: `rgray` is registered in `rd_clk`, then passed through `SYNC_STAGES` flip-flops in `wr_clk`. The result drives the full logic.

Metastability analysis, MTBF reasoning, and the bit-skew comparison are in [`ASYNCHRONOUS-FIFO/docs/clock_domain_crossing.md`](ASYNCHRONOUS-FIFO/docs/clock_domain_crossing.md).

---

## 🧮 Full and Empty Logic

Both flags are computed in the domain where they are used, from the synchronized pointer of the opposite domain.

| Flag | Clock domain | Condition |
|---|---|---|
| **Full** | `wr_clk` | `wgray_next == {~wq2_rgray[PTR_WIDTH-1:PTR_WIDTH-2], wq2_rgray[PTR_WIDTH-3:0]}` |
| **Empty** | `rd_clk` | `rgray_next == rq2_wgray` |

The full condition inverts the two MSBs of the synchronized read pointer. A Gray-coded pointer that is exactly one lap behind has its two top bits flipped relative to the write pointer, which is what this comparison detects.

Because the opposite pointer arrives through a synchronizer, the flags can be late by a few cycles. The FIFO can therefore show full or empty slightly after the true state changes, but it never reports a state that is not real.

---

## 🔄 Reset Strategy

- Each clock domain has its own reset input (`wr_rst_n`, `rd_rst_n`).
- Reset **asserts asynchronously**, so the FIFO clears immediately even if the clock is stopped.
- Reset **deasserts synchronously** through a 2-FF bridge in each domain (`reset_sync.sv`). This prevents recovery and removal violations on the internal flip-flops.
- The memory array is **not reset**, which keeps BRAM and LUTRAM inference intact. Pointers and flags are reset.

---

## 📁 Repository Structure

```text
.
├── ASYNCHRONOUS-FIFO/
│   ├── rtl/
│   │   ├── async_fifo.sv          # Top-level parameterized dual-clock FIFO
│   │   ├── gray_code.sv           # bin_to_gray and gray_to_bin modules
│   │   ├── synchronizer.sv        # Parameterized 2-FF CDC synchronizer
│   │   └── reset_sync.sv          # Async-assert, sync-deassert reset bridge
│   ├── testbench/
│   │   ├── async_fifo_tb.sv       # 18-scenario self-checking testbench
│   │   └── scoreboard.sv          # Reference queue scoreboard
│   ├── simulation/
│   │   ├── run_simulation.sh      # Linux/macOS (Icarus Verilog)
│   │   └── run_simulation.bat     # Windows (Icarus Verilog)
│   ├── synthesis/
│   │   └── synthesis.ys           # Yosys generic synthesis and stats
│   ├── docs/
│   │   ├── architecture.md
│   │   ├── clock_domain_crossing.md
│   │   └── verification.md
│   ├── waveforms/                 # Generated .vcd files are written here
│   ├── .gitignore
│   ├── LICENSE
│   └── README.md
└── src/                           # React + Vite + TypeScript workbench
```

---

## 🚀 Quick Start

### Prerequisites

| Tool | Purpose | Link |
|---|---|---|
| Icarus Verilog | Compile and simulate | [iverilog](https://steveicarus.github.io/iverilog/) |
| GTKWave | View waveforms | [gtkwave](https://gtkwave.sourceforge.net/) |
| Yosys | Generic synthesis (optional) | [yosyshq](https://yosyshq.net/yosys/) |
| Node.js 18+ | Run the workbench (optional) | [nodejs.org](https://nodejs.org/) |

### Simulate (Linux / macOS)

```bash
cd ASYNCHRONOUS-FIFO
bash simulation/run_simulation.sh
gtkwave waveforms/async_fifo.vcd
```

### Simulate (Windows)

```bat
cd ASYNCHRONOUS-FIFO
simulation\run_simulation.bat
gtkwave waveforms\async_fifo.vcd
```

### Synthesize

```bash
cd ASYNCHRONOUS-FIFO
yosys -s synthesis/synthesis.ys
```

---

## ✅ Verification

The testbench (`async_fifo_tb.sv`) runs 18 scenarios against a reference queue in `scoreboard.sv`. Every value read must match the value written, in order.

| # | Scenario group | What it checks |
|:---:|---|---|
| 1 | Reset | Flags and pointers come up in the correct state |
| 2 | Single write and read | One entry crosses the domain intact |
| 3 | Burst write and read | Multiple entries preserve order |
| 4 | Full boundary | `wr_full` asserts at capacity and writes are blocked |
| 5 | Empty boundary | `rd_empty` asserts when drained and reads are blocked |
| 6 | Overflow protection | Writes while full do not corrupt stored data |
| 7 | Underflow protection | Reads while empty do not corrupt the pointer |
| 8 | Simultaneous read and write | Both sides operate in the same window |
| 9 | Unrelated clock ratios | Correct behavior at several `wr_clk` to `rd_clk` ratios |
| 10 | Randomized traffic (LFSR) | Pseudo-random read and write patterns |
| 11 | Pointer wrap-around | Back-to-back bursts cross the address boundary |
| 12 | Mid-operation reset | Recovery after reset while data is in flight |
| 13 | Parameter sweeps | Multiple `DATA_WIDTH`, `FIFO_DEPTH`, and `SYNC_STAGES` configurations |

> **Status note:** the workbench runs the same 18 scenarios in the browser against a TypeScript model of the RTL. Native `iverilog` results are not recorded yet. Run the testbench locally and add the pass counts to [`ASYNCHRONOUS-FIFO/docs/verification.md`](ASYNCHRONOUS-FIFO/docs/verification.md) before citing them.

---

## 📈 Waveform Analysis

Open `waveforms/async_fifo.vcd` in GTKWave and add these signals:

| Signal | What to check |
|---|---|
| `wr_clk`, `rd_clk` | Two independent clocks with the intended ratio |
| `wr_rst_n`, `rd_rst_n` | Async assertion and synchronous deassertion |
| `wr_en`, `wr_full` | No write accepted while full |
| `rd_en`, `rd_empty` | No read accepted while empty |
| `wgray`, `rgray` | One bit changes per increment |
| `wq2_wgray`, `rq2_rgray` | Synchronized pointers lag their sources by the synchronizer depth |
| `rd_data` | Appears one `rd_clk` cycle after `rd_en` and matches write order |

---

## 🧪 Synthesis

Synthesis has **not yet been run** in this repository. The workbench's resource estimator is analytical and is not a substitute for a real Yosys run. No LUT count, flip-flop count, Fmax, or timing slack is claimed here.

```bash
yosys -s synthesis/synthesis.ys
```

Results will be added to this section after the run.

---

## 🌐 Web Workbench

The workbench is a React, TypeScript, and Vite app. It includes:

- **Dual-clock simulator** with independent `wr_clk` and `rd_clk` frequencies, phase offset, and reset bridges
- **Live block diagram** of both domains
- **Memory array viewer** and event log
- **Timing waveform viewer** with zoom, cursors, hex and binary radix, and `.vcd` export
- **18-scenario verification runner** with a live scoreboard
- **CDC explorer** comparing binary and Gray-coded bit skew
- **Analytical resource estimator** for registers, memory, and LUTs
- **Repository browser** for inspecting, copying, and downloading files, including the full `ASYNCHRONOUS-FIFO.zip`
- **Review page** with an engineering rubric and RTL and CDC interview questions

```bash
npm install
npm run dev        # development server
npm run build      # production build
```

---

## ⚠️ Limitations

- The workbench simulates a model of the RTL. It does not replace running the actual SystemVerilog through Icarus Verilog.
- Native simulation, Yosys synthesis, and FPGA implementation have not been recorded yet.
- Clock-ratio coverage is limited to the configurations in the testbench. Corner cases such as very large clock ratios are not exhaustively covered.
- No formal verification (for example, SVA or model checking) of the CDC properties yet.

---

## 🗺️ Roadmap

- [ ] Record native `iverilog` pass counts for all 18 scenarios
- [ ] Run Yosys synthesis and publish utilization numbers
- [ ] Add SystemVerilog Assertions for full, empty, and pointer-stability properties
- [ ] Add a formal CDC check with a commercial or open-source tool
- [ ] Add a first-word-fall-through (FWFT) read mode
- [ ] Implement on an FPGA board and measure with real clock domains

---

## 🛠️ Tools & Technologies

- **HDL**: SystemVerilog-2012 (`-g2012`)
- **Simulation and waveforms**: Icarus Verilog, GTKWave
- **Synthesis**: Yosys
- **Workbench**: React, TypeScript, Vite

---

## 📜 License

This project is licensed under the MIT License. See [`ASYNCHRONOUS-FIFO/LICENSE`](ASYNCHRONOUS-FIFO/LICENSE) for details.

---

