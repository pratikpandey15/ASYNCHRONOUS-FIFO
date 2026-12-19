#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

mkdir -p waveforms

echo "[1/3] Compiling SystemVerilog RTL and testbench with Icarus Verilog..."
iverilog -g2012 -Wall \
  -o waveforms/async_fifo_sim.vvp \
  rtl/gray_code.sv \
  rtl/synchronizer.sv \
  rtl/reset_sync.sv \
  rtl/async_fifo.sv \
  testbench/scoreboard.sv \
  testbench/async_fifo_tb.sv

echo "[2/3] Running simulation with vvp..."
vvp waveforms/async_fifo_sim.vvp

echo "[3/3] Done. Waveform written to waveforms/async_fifo.vcd"
echo "Open in GTKWave with: gtkwave waveforms/async_fifo.vcd"
