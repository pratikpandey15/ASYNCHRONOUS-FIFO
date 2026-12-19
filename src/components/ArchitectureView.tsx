import React, { useState } from 'react';
import {
  binToGray,
  estimateResources,
  FifoConfig,
  formatBin,
  invertTwoMsb,
} from '../sim/asyncFifoSim';

interface ArchitectureViewProps {
  config: FifoConfig;
}

export const ArchitectureView: React.FC<ArchitectureViewProps> = ({ config }) => {
  const [depth, setDepth] = useState<FifoConfig['fifoDepth']>(config.fifoDepth === 64 ? 16 : config.fifoDepth);
  const [selectedBin, setSelectedBin] = useState(3);
  const [estWidth, setEstWidth] = useState<FifoConfig['dataWidth']>(config.dataWidth);
  const [estDepth, setEstDepth] = useState<FifoConfig['fifoDepth']>(config.fifoDepth);

  const addrWidth = Math.log2(depth);
  const ptrWidth = addrWidth + 1;
  const maxStates = depth * 2;
  const validBin = selectedBin % maxStates;
  const gray = binToGray(validBin);
  const fullPartnerBin = (validBin + depth) % maxStates;
  const fullPartnerGray = binToGray(fullPartnerBin);
  const expectedInverted = invertTwoMsb(gray, ptrWidth);

  // Bit skew demo: 7 (0111) -> 8 (1000) in 4-bit binary vs Gray
  const demoA = depth - 1;
  const demoB = depth;
  const demoBinA = formatBin(demoA, ptrWidth);
  const demoBinB = formatBin(demoB, ptrWidth);
  const demoGrayA = formatBin(binToGray(demoA), ptrWidth);
  const demoGrayB = formatBin(binToGray(demoB), ptrWidth);
  const binFlipCount = demoBinA.split('').filter((ch, i) => ch !== demoBinB[i]).length;
  const grayFlipCount = demoGrayA.split('').filter((ch, i) => ch !== demoGrayB[i]).length;

  const est = estimateResources({
    ...config,
    dataWidth: estWidth,
    fifoDepth: estDepth,
  });

  return (
    <div className="space-y-6">
      {/* Intro summary */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Clock-Domain Crossing Architecture &amp; Proofs
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              Explore why multi-bit binary pointers fail across asynchronous clocks, why reflected
              Gray coding guarantees single-bit transitions, and why full detection inverts the two
              most significant bits.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <label htmlFor="arch-depth">Inspect depth:</label>
            <select
              id="arch-depth"
              value={depth}
              onChange={(e) => {
                const d = Number(e.target.value) as FifoConfig['fifoDepth'];
                setDepth(d);
                setSelectedBin(Math.min(selectedBin, d * 2 - 1));
              }}
              className="px-2.5 py-1 font-mono border border-slate-300 rounded bg-white"
            >
              {[4, 8, 16, 32].map((d) => (
                <option key={d} value={d}>{d} words (PTR={Math.log2(d) + 1}b)</option>
              ))}
            </select>
          </div>
        </div>

        {/* Interactive Bit-Transition Comparison at Midpoint Wrap */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5">
          <div className="border border-red-200 bg-red-50/30 rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-red-900">Unsafe: Binary Pointer Crossing</span>
              <span className="text-xs font-mono text-red-700 font-semibold">
                {binFlipCount} bits toggle simultaneously
              </span>
            </div>
            <div className="font-mono text-sm flex items-center gap-3 my-3">
              <span className="px-2.5 py-1 bg-white border border-red-200 rounded">{demoBinA}</span>
              <span className="text-slate-400">({demoA} → {demoB})</span>
              <span className="px-2.5 py-1 bg-white border border-red-200 rounded">{demoBinB}</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              During the transition from {demoA} to {demoB}, {binFlipCount} wires race toward the
              destination flip-flops. Even with a 2-FF synchronizer on each bit, routing skew can
              latch a false combination such as <code className="font-mono">{'1'.repeat(ptrWidth)}</code> or{' '}
              <code className="font-mono">{'0'.repeat(ptrWidth)}</code>, corrupting full/empty flags.
            </p>
          </div>

          <div className="border border-emerald-200 bg-emerald-50/30 rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-emerald-900">Safe: Reflected Gray Code Crossing</span>
              <span className="text-xs font-mono text-emerald-800 font-semibold">
                {grayFlipCount} bit toggles
              </span>
            </div>
            <div className="font-mono text-sm flex items-center gap-3 my-3">
              <span className="px-2.5 py-1 bg-white border border-emerald-200 rounded">{demoGrayA}</span>
              <span className="text-slate-400">({demoA} → {demoB})</span>
              <span className="px-2.5 py-1 bg-white border border-emerald-200 rounded">{demoGrayB}</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Using <code className="font-mono">G = (B &gt;&gt; 1) ^ B</code>, only 1 bit changes per
              increment. Across an asynchronous clock edge, the 2-FF synchronizer resolves that
              single bit to either the old valid pointer or the new valid pointer — never a corrupt
              intermediate state.
            </p>
          </div>
        </div>
      </section>

      {/* Two-MSB Inversion Interactive Proof */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Interactive Proof: Two-MSB Inversion Full Check
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Select any read pointer below to verify that adding FIFO_DEPTH ({depth}) flips the top
              two Gray bits while keeping all lower {ptrWidth - 2} bit(s) identical.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600">
            wgray_next == &#123;~wq2_rptr[{ptrWidth - 1}:{ptrWidth - 2}], wq2_rptr[{ptrWidth - 3}:0]&#125;
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-6 items-start">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="rbin-slider" className="text-slate-700 font-medium">
                Read pointer rbin
              </label>
              <span className="font-mono text-teal-700 font-semibold">{validBin}</span>
            </div>
            <input
              id="rbin-slider"
              type="range"
              min={0}
              max={maxStates - 1}
              value={validBin}
              onChange={(e) => setSelectedBin(Number(e.target.value))}
              className="w-full accent-teal-600"
            />

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs font-mono">
              <div className="p-3 flex items-center justify-between">
                <span className="text-slate-500">rbin → rgray</span>
                <span className="text-teal-800 font-semibold">
                  {formatBin(validBin, ptrWidth)} → {formatBin(gray, ptrWidth)}
                </span>
              </div>
              <div className="p-3 flex items-center justify-between">
                <span className="text-slate-500">wbin = rbin + {depth}</span>
                <span className="text-blue-800 font-semibold">
                  {fullPartnerBin} ({formatBin(fullPartnerBin, ptrWidth)})
                </span>
              </div>
              <div className="p-3 flex items-center justify-between">
                <span className="text-slate-500">wgray (actual)</span>
                <span className="text-blue-800 font-semibold">
                  <span className="underline">{formatBin(fullPartnerGray, ptrWidth).slice(0, 2)}</span>
                  <span>{formatBin(fullPartnerGray, ptrWidth).slice(2)}</span>
                </span>
              </div>
              <div className="p-3 flex items-center justify-between">
                <span className="text-slate-500">2-MSB inverted rgray</span>
                <span className="text-emerald-800 font-semibold">
                  <span className="underline">{formatBin(expectedInverted, ptrWidth).slice(0, 2)}</span>
                  <span>{formatBin(expectedInverted, ptrWidth).slice(2)}</span>
                  {expectedInverted === fullPartnerGray ? '  (MATCH)' : '  (ERR)'}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              This is why <code className="font-mono">FIFO_DEPTH</code> must be a power of 2 and at
              least 4: <code className="font-mono">DEPTH=4</code> gives{' '}
              <code className="font-mono">PTR_WIDTH=3</code>, the smallest width where{' '}
              <code className="font-mono">[PTR_WIDTH-3:0]</code> is a legal Verilog slice.
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="max-h-[280px] overflow-y-auto">
              <table className="w-full text-xs font-mono">
                <thead className="bg-slate-50 text-slate-500 sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="text-left py-2 px-3 font-medium">Dec</th>
                    <th className="text-left py-2 px-3 font-medium">Binary</th>
                    <th className="text-left py-2 px-3 font-medium">Gray</th>
                    <th className="text-left py-2 px-3 font-medium">Full Partner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Array.from({ length: maxStates }, (_, idx) => {
                    const g = binToGray(idx);
                    const isSelected = idx === validBin;
                    const isPartner = idx === fullPartnerBin;
                    return (
                      <tr
                        key={idx}
                        onClick={() => setSelectedBin(idx)}
                        className={`cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50 text-teal-900 font-semibold'
                            : isPartner
                            ? 'bg-blue-50 text-blue-900 font-semibold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <td className="py-1.5 px-3">{idx}</td>
                        <td className="py-1.5 px-3">{formatBin(idx, ptrWidth)}</td>
                        <td className="py-1.5 px-3">{formatBin(g, ptrWidth)}</td>
                        <td className="py-1.5 px-3 text-slate-500">
                          {isSelected ? 'rptr (selected)' : isPartner ? 'wptr (full match)' : formatBin(invertTwoMsb(g, ptrWidth), ptrWidth)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Analytical Resource Estimator & Synthesis Note */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Analytical Resource Estimate &amp; Dual-Clock Memory Mapping
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Closed-form RTL register and storage bit calculations (not a Yosys synthesis report —
              Yosys is not installed in this container). Run{' '}
              <code className="font-mono">yosys -s synthesis/synthesis.ys</code> locally for exact
              gate/cell counts.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <select
              value={estWidth}
              onChange={(e) => setEstWidth(Number(e.target.value) as FifoConfig['dataWidth'])}
              className="px-2 py-1 border border-slate-300 rounded bg-white"
              aria-label="Estimate data width"
            >
              {[4, 8, 16, 32].map((w) => (
                <option key={w} value={w}>{w}-bit</option>
              ))}
            </select>
            <span className="text-slate-400">×</span>
            <select
              value={estDepth}
              onChange={(e) => setEstDepth(Number(e.target.value) as FifoConfig['fifoDepth'])}
              className="px-2 py-1 border border-slate-300 rounded bg-white"
              aria-label="Estimate FIFO depth"
            >
              {[4, 8, 16, 32, 64].map((d) => (
                <option key={d} value={d}>{d}-deep</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-[11px] text-slate-500">Memory Array Bits</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">{est.memBits}</div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">{estWidth} × {estDepth} (unreset)</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-500">Exact Control &amp; Output FFs</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">{est.totalFfs}</div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              ptr {est.ptrFfs} · sync {est.syncFfs} · rst {est.rstSyncFfs} · flags {est.flagAndCountFfs}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-500">Rough LUT Order</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">~{est.estimatedLuts}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Heuristic analytical estimate</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-500">FPGA RAM Mapping</div>
            <div className="mt-1 text-xs text-slate-700 leading-relaxed">{est.bramFitNote}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs text-slate-700">
          <div className="border border-slate-200 rounded p-3.5">
            <div className="font-semibold text-slate-900 mb-1">Reset Strategy</div>
            <p className="leading-relaxed">
              Each clock domain uses <code className="font-mono">reset_sync</code> (async assertion,
              2-FF synchronous deassertion) to prevent recovery/removal timing violations while
              ensuring both domains enter reset immediately even if a clock stops.
            </p>
          </div>
          <div className="border border-slate-200 rounded p-3.5">
            <div className="font-semibold text-slate-900 mb-1">Read Latency Behavior</div>
            <p className="leading-relaxed">
              Registered synchronous read output updates <code className="font-mono">rd_data</code>{' '}
              on the rising <code className="font-mono">rd_clk</code> edge when{' '}
              <code className="font-mono">rd_en &amp;&amp; !empty</code> (1-cycle read latency,
              standard BRAM-friendly pattern).
            </p>
          </div>
          <div className="border border-slate-200 rounded p-3.5">
            <div className="font-semibold text-slate-900 mb-1">Physical Timing Constraints</div>
            <p className="leading-relaxed">
              Not physically validated on FPGA silicon. Before tapeout or bitstream build, apply{' '}
              <code className="font-mono">ASYNC_REG</code> placement attributes and{' '}
              <code className="font-mono">set_max_delay -datapath_only</code> bounded below one
              source clock period.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
