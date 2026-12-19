@echo off
setlocal enabledelayedexpansion

cd /d "%~dp0\.."
if not exist waveforms mkdir waveforms

echo [1/3] Compiling SystemVerilog RTL and testbench with Icarus Verilog...
iverilog -g2012 -Wall -o waveforms\async_fifo_sim.vvp rtl\gray_code.sv rtl\synchronizer.sv rtl\reset_sync.sv rtl\async_fifo.sv testbench\scoreboard.sv testbench\async_fifo_tb.sv
if errorlevel 1 exit /b 1

echo [2/3] Running simulation with vvp...
vvp waveforms\async_fifo_sim.vvp
if errorlevel 1 exit /b 1

echo [3/3] Done. Open waveform with: gtkwave waveforms\async_fifo.vcd
