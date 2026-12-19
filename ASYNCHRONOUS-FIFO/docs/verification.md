# Verification Plan & Testbench Coverage

## Testbench Structure
- `testbench/scoreboard.sv`: Ring-buffer reference queue recording accepted writes and verifying strict FIFO ordering and data integrity on every read.
- `testbench/async_fifo_tb.sv`: Self-checking SystemVerilog testbench driving two independent clocks (`wr_clk`, `rd_clk`) across 18 scenarios plus a secondary `16x8` parameterized DUT instance.

## 18 Covered Scenarios
1. Reset initialization (`empty=1`, `full=0`, `almost_empty=1`, `almost_full=0`, `counts=0`)
2. Single-word write (`empty` clears after 2-FF sync)
3. Single-word read (matches written word, `empty` re-asserts)
4. Multi-word burst write
5. Multi-word ordered readback
6. Fill FIFO completely (`FIFO_DEPTH` words)
7. Verify `full` assertion
8. Attempt write while `full` (verify write ignored & `wr_overflow` pulse)
9. Drain FIFO completely
10. Verify `empty` assertion
11. Attempt read while `empty` (verify read ignored & `rd_underflow` pulse)
12. Simultaneous read & write operations
13. Unrelated clock ratios (125 MHz / 36.5 MHz and ~44.2 MHz / ~142.8 MHz)
14. Randomized write/read traffic
15. Back-to-back burst transactions
16. Reset during active mid-flight operation + recovery
17. End-to-end scoreboard data integrity verification
18. Secondary parameterized configuration (`DATA_WIDTH=16`, `FIFO_DEPTH=8`)

## Running Locally with Icarus Verilog & GTKWave
```bash
bash simulation/run_simulation.sh
gtkwave waveforms/async_fifo.vcd
```

## Execution Honesty Note
Icarus Verilog (`iverilog`/`vvp`), GTKWave, and Yosys are **not installed** in the sandbox container used to generate these files. No Icarus/Yosys logs are fabricated. Execute the scripts locally to capture signed-off simulator logs and `.vcd` screenshots.
