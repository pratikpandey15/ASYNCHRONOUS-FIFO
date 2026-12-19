import asyncFifoSv from '../../ASYNCHRONOUS-FIFO/rtl/async_fifo.sv?raw';
import grayCodeSv from '../../ASYNCHRONOUS-FIFO/rtl/gray_code.sv?raw';
import synchronizerSv from '../../ASYNCHRONOUS-FIFO/rtl/synchronizer.sv?raw';
import resetSyncSv from '../../ASYNCHRONOUS-FIFO/rtl/reset_sync.sv?raw';
import asyncFifoTbSv from '../../ASYNCHRONOUS-FIFO/testbench/async_fifo_tb.sv?raw';
import scoreboardSv from '../../ASYNCHRONOUS-FIFO/testbench/scoreboard.sv?raw';
import runSimSh from '../../ASYNCHRONOUS-FIFO/simulation/run_simulation.sh?raw';
import runSimBat from '../../ASYNCHRONOUS-FIFO/simulation/run_simulation.bat?raw';
import synthesisYs from '../../ASYNCHRONOUS-FIFO/synthesis/synthesis.ys?raw';
import archMd from '../../ASYNCHRONOUS-FIFO/docs/architecture.md?raw';
import cdcMd from '../../ASYNCHRONOUS-FIFO/docs/clock_domain_crossing.md?raw';
import verifMd from '../../ASYNCHRONOUS-FIFO/docs/verification.md?raw';
import readmeMd from '../../ASYNCHRONOUS-FIFO/README.md?raw';
import gitignoreTxt from '../../ASYNCHRONOUS-FIFO/.gitignore?raw';
import licenseTxt from '../../ASYNCHRONOUS-FIFO/LICENSE?raw';

export interface RepoFile {
  path: string;
  folder: 'rtl' | 'testbench' | 'simulation' | 'synthesis' | 'docs' | 'root';
  language: 'sv' | 'bash' | 'bat' | 'yosys' | 'md' | 'text';
  description: string;
  content: string;
}

export const REPO_FILES: RepoFile[] = [
  {
    path: 'rtl/async_fifo.sv',
    folder: 'rtl',
    language: 'sv',
    description: 'Top-level parameterized dual-clock FIFO with overflow/underflow & occupancy',
    content: asyncFifoSv,
  },
  {
    path: 'rtl/gray_code.sv',
    folder: 'rtl',
    language: 'sv',
    description: 'Combinational Binary-to-Gray and Gray-to-Binary converters',
    content: grayCodeSv,
  },
  {
    path: 'rtl/synchronizer.sv',
    folder: 'rtl',
    language: 'sv',
    description: 'Parameterized 2-FF CDC synchronizer with ASYNC_REG placement hint',
    content: synchronizerSv,
  },
  {
    path: 'rtl/reset_sync.sv',
    folder: 'rtl',
    language: 'sv',
    description: 'Asynchronous-assert, synchronous-deassert reset bridge per clock domain',
    content: resetSyncSv,
  },
  {
    path: 'testbench/async_fifo_tb.sv',
    folder: 'testbench',
    language: 'sv',
    description: 'Self-checking 18-scenario SystemVerilog testbench with VCD dump',
    content: asyncFifoTbSv,
  },
  {
    path: 'testbench/scoreboard.sv',
    folder: 'testbench',
    language: 'sv',
    description: 'Icarus-compatible ring-buffer reference queue scoreboard',
    content: scoreboardSv,
  },
  {
    path: 'simulation/run_simulation.sh',
    folder: 'simulation',
    language: 'bash',
    description: 'Linux/macOS Icarus Verilog compilation & simulation script',
    content: runSimSh,
  },
  {
    path: 'simulation/run_simulation.bat',
    folder: 'simulation',
    language: 'bat',
    description: 'Windows Icarus Verilog compilation & simulation script',
    content: runSimBat,
  },
  {
    path: 'synthesis/synthesis.ys',
    folder: 'synthesis',
    language: 'yosys',
    description: 'Yosys generic elaboration, synthesis, and cell statistics script',
    content: synthesisYs,
  },
  {
    path: 'docs/architecture.md',
    folder: 'docs',
    language: 'md',
    description: 'Module hierarchy, parameter constraints, and read latency specification',
    content: archMd,
  },
  {
    path: 'docs/clock_domain_crossing.md',
    folder: 'docs',
    language: 'md',
    description: 'CDC design proofs: Gray coding, 2-MSB inversion, and reset strategy',
    content: cdcMd,
  },
  {
    path: 'docs/verification.md',
    folder: 'docs',
    language: 'md',
    description: '18-scenario test plan and local execution instructions',
    content: verifMd,
  },
  {
    path: 'README.md',
    folder: 'root',
    language: 'md',
    description: 'Project overview, diagrams, equations, and usage guide',
    content: readmeMd,
  },
  {
    path: '.gitignore',
    folder: 'root',
    language: 'text',
    description: 'Ignores generated waveforms, VVP binaries, and synthesis logs',
    content: gitignoreTxt,
  },
  {
    path: 'LICENSE',
    folder: 'root',
    language: 'text',
    description: 'MIT open-source license',
    content: licenseTxt,
  },
];
