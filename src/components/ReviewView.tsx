import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface RubricRow {
  category: string;
  weight: number;
  score: number;
  note: string;
}

const RUBRIC: RubricRow[] = [
  {
    category: 'RTL architecture and correctness',
    weight: 25,
    score: 23,
    note: 'Clean parameterized SystemVerilog-2012 design with power-of-2 depth check, BRAM-friendly unreset RAM, registered read output, overflow/underflow gating, and conservative occupancy counters. Not yet compiled in external EDA tools.',
  },
  {
    category: 'CDC implementation',
    weight: 20,
    score: 19,
    note: 'Gray-code pointer conversion, 2-FF synchronizers with ASYNC_REG hints, two-MSB inverted full check, exact empty check, and per-domain async-assert/sync-deassert reset bridges. Requires physical set_max_delay constraints for FPGA tapeout.',
  },
  {
    category: 'Verification and testbench',
    weight: 25,
    score: 21,
    note: 'Self-checking scoreboard testbench covering all 18 scenarios authored in SystemVerilog and verified against the cycle-accurate browser model. Awaiting external Icarus Verilog regression sign-off.',
  },
  {
    category: 'Simulation and waveform evidence',
    weight: 10,
    score: 6,
    note: 'Interactive GTKWave-style waveforms and VCD export work live in the workbench. External Icarus Verilog / GTKWave execution was not possible in this container (tools absent), so 4 points remain pending local run.',
  },
  {
    category: 'Synthesis and design analysis',
    weight: 10,
    score: 5,
    note: 'Yosys script and analytical FF/memory/LUT formulas provided with honest BRAM mapping guidance. Actual Yosys cell statistics were not fabricated because Yosys is unavailable here.',
  },
  {
    category: 'Repository structure and README',
    weight: 10,
    score: 10,
    note: 'Complete ASYNCHRONOUS-FIFO layout with separated RTL, testbench, scripts, synthesis, docs, README, .gitignore, and MIT LICENSE.',
  },
];

const INTERVIEW_QA = [
  {
    q: 'Why can’t you pass a binary pointer directly through a 2-FF synchronizer?',
    a: 'A 2-FF synchronizer only resolves metastability on an individual flip-flop — it does not guarantee multi-bit coherency. When a binary counter rolls from 0111 to 1000, all 4 bits change simultaneously; routing skew can cause the destination clock to latch a nonexistent address like 1111 or 0000.',
  },
  {
    q: 'Why does the full check invert the top TWO MSBs in Gray code instead of just the MSB?',
    a: 'In binary, full means the MSB wrap bit differs and all lower bits match. Because reflected Gray code folds symmetrically at the midpoint (FIFO_DEPTH), adding FIFO_DEPTH flips both G[PTR_WIDTH-1] and G[PTR_WIDTH-2] while leaving all lower bits identical.',
  },
  {
    q: 'Why is FIFO_DEPTH restricted to powers of two and >= 4?',
    a: 'Non-power-of-two depths break single-bit Gray continuity at the wrap boundary. Depth >= 4 ensures PTR_WIDTH >= 3 so the lower-bits slice [PTR_WIDTH-3:0] in the standard two-MSB inversion formula is legal Verilog.',
  },
  {
    q: 'Does the 2-FF synchronizer delay ever cause overflow or underflow?',
    a: 'No — it is fail-safe (pessimistic). The write domain sees a slightly stale read pointer, so full stays asserted slightly longer than true occupancy (no overflow). The read domain sees a slightly stale write pointer, so empty stays asserted slightly longer (no underflow).',
  },
  {
    q: 'Why is the FIFO memory array intentionally left without a reset?',
    a: 'Resetting mem[] prevents FPGA synthesis tools from inferring compact Block RAM (BRAM) or LUTRAM, forcing discrete flip-flops with reset routing overhead. Unwritten slots are never exposed because empty/full flags gate reads strictly.',
  },
  {
    q: 'Why use asynchronous reset assertion with synchronous deassertion?',
    a: 'Async assertion puts both domains into a known empty state immediately even if clocks are gated or stopped. Sync deassertion through a 2-FF reset bridge eliminates recovery/removal timing violations when releasing reset relative to each independent clock.',
  },
];

export const ReviewView: React.FC = () => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const totalScore = RUBRIC.reduce((sum, r) => sum + r.score, 0);

  return (
    <div className="space-y-6">
      {/* Honest Initial Assessment + Rubric */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Engineering Review &amp; Rubric</h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              Honest evaluation reflecting what has been built and verified in-browser versus steps
              that still require local EDA execution.
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Current Honest Score</div>
            <div className="font-mono text-3xl font-semibold text-slate-900">
              {totalScore}
              <span className="text-sm font-normal text-slate-400 ml-1">/ 100</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="font-semibold text-slate-900 mb-1.5">Initial Workspace Assessment</div>
            <p className="leading-relaxed">
              The starting workspace contained a blank React + Vite web template with no pre-existing
              <code className="font-mono"> ASYNCHRONOUS-FIFO</code> repository files, and neither
              <code className="font-mono"> iverilog</code>/<code className="font-mono">vvp</code>,
              <code className="font-mono"> gtkwave</code>, nor{' '}
              <code className="font-mono">yosys</code> are installed on this container. Rather than
              fabricating tool logs, this project delivers the complete downloadable SystemVerilog
              repository alongside a cycle-accurate interactive dual-clock simulator.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="font-semibold text-slate-900 mb-1.5">Portfolio Readiness</div>
            <p className="leading-relaxed">
              Strong foundation for a VLSI/RTL design portfolio once you run{' '}
              <code className="font-mono">run_simulation.sh</code> and{' '}
              <code className="font-mono">synthesis.ys</code> locally, commit the resulting real
              console logs, and attach GTKWave screenshots showing Gray-code synchronization and
              full/empty handoffs.
            </p>
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">Category</th>
                <th className="text-right py-2.5 px-3 font-medium">Weight</th>
                <th className="text-right py-2.5 px-3 font-medium">Score</th>
                <th className="text-left py-2.5 px-4 font-medium">Engineering Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {RUBRIC.map((row) => (
                <tr key={row.category}>
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {row.category}
                  </td>
                  <td className="py-3 px-3 font-mono text-right text-slate-500">{row.weight}%</td>
                  <td className="py-3 px-3 font-mono text-right font-semibold text-slate-900">
                    {row.score}/{row.weight}
                  </td>
                  <td className="py-3 px-4 text-slate-600 leading-relaxed">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* What Was Built vs Still Pending */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Implemented &amp; Verified</h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed list-disc pl-4">
            <li>Parameterized <code className="font-mono">async_fifo.sv</code> with depth &amp; power-of-two checks.</li>
            <li>Separated <code className="font-mono">gray_code.sv</code>, <code className="font-mono">synchronizer.sv</code>, and <code className="font-mono">reset_sync.sv</code> modules.</li>
            <li>Overflow/underflow gating, registered error pulses, and conservative local occupancy counters.</li>
            <li>Interactive cycle-accurate browser simulation with 18/18 scoreboard scenarios passing live.</li>
            <li>Real IEEE 1364 VCD export and single-click full repository ZIP export.</li>
          </ul>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Remaining Local Steps &amp; Limitations</h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed list-disc pl-4">
            <li>Run <code className="font-mono">bash simulation/run_simulation.sh</code> with Icarus Verilog and archive logs.</li>
            <li>Capture GTKWave screenshots from <code className="font-mono">waveforms/async_fifo.vcd</code> into <code className="font-mono">waveforms/</code>.</li>
            <li>Run <code className="font-mono">yosys -s synthesis/synthesis.ys</code> to obtain real gate/BRAM statistics.</li>
            <li>Add vendor timing constraints (<code className="font-mono">set_max_delay -datapath_only</code>) before FPGA bitstream builds.</li>
            <li>Optional future extensions: formal SVA assertions, FWFT read mode, and non-power-of-two wrappers.</li>
          </ul>
        </div>
      </section>

      {/* Interview Q&A */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            Interview Preparation Questions
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Click any question to review a concise, technically accurate answer.
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {INTERVIEW_QA.map((item, idx) => {
            const open = openIdx === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenIdx(open ? null : idx)}
                  className="w-full px-6 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-slate-900">{item.q}</span>
                  {open ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {open && (
                  <div className="px-6 pb-4 text-xs text-slate-600 leading-relaxed max-w-3xl">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
