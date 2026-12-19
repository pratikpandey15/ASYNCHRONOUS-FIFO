import React, { useMemo, useState } from 'react';
import { Download, ZoomIn, ZoomOut } from 'lucide-react';
import { exportToVcd, FifoState, formatBin, formatHex, WaveSample } from '../sim/asyncFifoSim';

interface WaveformViewerProps {
  state: FifoState;
  compact?: boolean;
}

interface TraceDef {
  key: keyof WaveSample;
  label: string;
  domain: 'WR' | 'RD' | 'CDC' | 'RST';
  kind: 'bit' | 'hex' | 'ptr';
  color: string;
}

const TRACE_DEFS: TraceDef[] = [
  { key: 'wrClk', label: 'wr_clk', domain: 'WR', kind: 'bit', color: '#60A5FA' },
  { key: 'rdClk', label: 'rd_clk', domain: 'RD', kind: 'bit', color: '#2DD4BF' },
  { key: 'wrRstSyncN', label: 'wr_rst_sync_n', domain: 'RST', kind: 'bit', color: '#94A3B8' },
  { key: 'rdRstSyncN', label: 'rd_rst_sync_n', domain: 'RST', kind: 'bit', color: '#94A3B8' },
  { key: 'wrEn', label: 'wr_en', domain: 'WR', kind: 'bit', color: '#93C5FD' },
  { key: 'wrData', label: 'wr_data', domain: 'WR', kind: 'hex', color: '#60A5FA' },
  { key: 'wbin', label: 'wbin', domain: 'WR', kind: 'ptr', color: '#3B82F6' },
  { key: 'wgray', label: 'wgray', domain: 'CDC', kind: 'ptr', color: '#818CF8' },
  { key: 'rq1Wptr', label: 'rq1_wptr', domain: 'CDC', kind: 'ptr', color: '#A78BFA' },
  { key: 'rq2Wptr', label: 'rq2_wptr', domain: 'CDC', kind: 'ptr', color: '#2DD4BF' },
  { key: 'full', label: 'full', domain: 'WR', kind: 'bit', color: '#F87171' },
  { key: 'wrOverflow', label: 'wr_overflow', domain: 'WR', kind: 'bit', color: '#EF4444' },
  { key: 'rdEn', label: 'rd_en', domain: 'RD', kind: 'bit', color: '#5EEAD4' },
  { key: 'rdData', label: 'rd_data', domain: 'RD', kind: 'hex', color: '#2DD4BF' },
  { key: 'rbin', label: 'rbin', domain: 'RD', kind: 'ptr', color: '#14B8A6' },
  { key: 'rgray', label: 'rgray', domain: 'CDC', kind: 'ptr', color: '#34D399' },
  { key: 'wq2Rptr', label: 'wq2_rptr', domain: 'CDC', kind: 'ptr', color: '#60A5FA' },
  { key: 'empty', label: 'empty', domain: 'RD', kind: 'bit', color: '#FBBF24' },
  { key: 'rdUnderflow', label: 'rd_underflow', domain: 'RD', kind: 'bit', color: '#EF4444' },
];

export const WaveformViewer: React.FC<WaveformViewerProps> = ({ state, compact = false }) => {
  const [pxPerStep, setPxPerStep] = useState(34);
  const [ptrRadix, setPtrRadix] = useState<'bin' | 'dec'>('bin');
  const [cursorIdx, setCursorIdx] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(!compact);

  const visibleTraces = useMemo(() => {
    if (showAll) return TRACE_DEFS;
    return TRACE_DEFS.filter((t) =>
      ['wrClk', 'rdClk', 'wrEn', 'wgray', 'rq2Wptr', 'full', 'rdEn', 'rdData', 'rgray', 'wq2Rptr', 'empty'].includes(t.key)
    );
  }, [showAll]);

  const samples = state.waves;
  const rowH = 26;
  const headerH = 24;
  const totalW = Math.max(640, samples.length * pxPerStep + 40);
  const activeIdx = cursorIdx !== null && cursorIdx < samples.length ? cursorIdx : samples.length - 1;
  const activeSample = samples[activeIdx];

  const handleExportVcd = () => {
    const vcd = exportToVcd(state);
    const blob = new Blob([vcd], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `async_fifo_${state.config.dataWidth}x${state.config.fifoDepth}.vcd`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatValue = (sample: WaveSample, trace: TraceDef) => {
    const raw = sample[trace.key] as number;
    if (trace.kind === 'bit') return String(raw);
    if (trace.kind === 'hex') return formatHex(raw, state.config.dataWidth);
    return ptrRadix === 'bin' ? formatBin(raw, state.ptrWidth) : String(raw);
  };

  return (
    <div className="bg-[#0B0F17] border border-slate-800 rounded-lg overflow-hidden text-slate-200">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800 bg-[#0F1522]">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-100">Timing Waveform</span>
          <span className="text-slate-600">·</span>
          <span className="font-mono text-slate-400">
            {samples.length} events · t = {activeSample ? activeSample.timeNs.toFixed(1) : '0.0'} ns
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="px-2.5 py-1 text-[11px] font-medium text-slate-300 border border-slate-700 rounded hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAll ? 'Compact signals' : 'Show all 19 signals'}
          </button>
          <button
            type="button"
            onClick={() => setPtrRadix((r) => (r === 'bin' ? 'dec' : 'bin'))}
            className="px-2.5 py-1 text-[11px] font-mono text-slate-300 border border-slate-700 rounded hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ptr: {ptrRadix.toUpperCase()}
          </button>
          <div className="flex items-center border border-slate-700 rounded overflow-hidden">
            <button
              type="button"
              onClick={() => setPxPerStep((p) => Math.max(18, p - 8))}
              className="px-2 py-1 text-slate-300 hover:bg-slate-800 cursor-pointer"
              title="Zoom out"
              aria-label="Zoom out waveform"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPxPerStep((p) => Math.min(72, p + 8))}
              className="px-2 py-1 text-slate-300 hover:bg-slate-800 border-l border-slate-700 cursor-pointer"
              title="Zoom in"
              aria-label="Zoom in waveform"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportVcd}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-100 bg-slate-800 border border-slate-600 rounded hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export VCD
          </button>
        </div>
      </div>

      {/* Main split pane: Signal list + SVG waveform canvas */}
      <div className="flex">
        {/* Sticky Signal Names + Active Cursor Values */}
        <div className="w-[210px] shrink-0 border-r border-slate-800 bg-[#0D1320] select-none">
          <div className="h-[24px] px-3 flex items-center justify-between text-[10px] font-mono text-slate-500 border-b border-slate-800">
            <span>SIGNAL</span>
            <span>VAL</span>
          </div>
          {visibleTraces.map((trace) => {
            const val = activeSample ? formatValue(activeSample, trace) : '-';
            return (
              <div
                key={trace.key}
                className="h-[26px] px-3 flex items-center justify-between text-[11px] font-mono border-b border-slate-800/50"
              >
                <span className="truncate text-slate-300">{trace.label}</span>
                <span className="ml-2 shrink-0 text-[11px]" style={{ color: trace.color }}>
                  {val}
                </span>
              </div>
            );
          })}
        </div>

        {/* Scrollable Waveform Canvas */}
        <div
          className="flex-1 overflow-x-auto dark-scroll cursor-crosshair relative"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left + e.currentTarget.scrollLeft;
            const idx = Math.floor(x / pxPerStep);
            if (idx >= 0 && idx < samples.length) {
              setCursorIdx(idx);
            }
          }}
          onMouseLeave={() => setCursorIdx(null)}
        >
          <svg
            width={totalW}
            height={headerH + visibleTraces.length * rowH}
            className="block font-mono"
          >
            {/* Time ruler */}
            <rect x={0} y={0} width={totalW} height={headerH} fill="#0F1522" />
            <line x1={0} y1={headerH} x2={totalW} y2={headerH} stroke="#1E293B" strokeWidth={1} />
            {samples.map((s, i) => {
              const x = i * pxPerStep;
              const showLabel = pxPerStep >= 30 || i % 2 === 0;
              return (
                <g key={i}>
                  <line
                    x1={x}
                    y1={headerH}
                    x2={x}
                    y2={headerH + visibleTraces.length * rowH}
                    stroke="#1E293B"
                    strokeWidth={0.5}
                  />
                  {showLabel && (
                    <text x={x + 3} y={15} fill="#64748B" fontSize={9.5}>
                      {s.timeNs.toFixed(0)}ns
                    </text>
                  )}
                </g>
              );
            })}

            {/* Trace rows */}
            {visibleTraces.map((trace, rowIdx) => {
              const yTop = headerH + rowIdx * rowH;
              const yHigh = yTop + 5;
              const yLow = yTop + rowH - 5;
              const yMid = yTop + rowH / 2;

              if (trace.kind === 'bit') {
                let d = '';
                for (let i = 0; i < samples.length; i++) {
                  const val = samples[i][trace.key] as number;
                  const y = val ? yHigh : yLow;
                  const x0 = i * pxPerStep;
                  const x1 = x0 + pxPerStep;
                  if (i === 0) {
                    d += `M ${x0} ${y} L ${x1} ${y}`;
                  } else {
                    const prevVal = samples[i - 1][trace.key] as number;
                    const yPrev = prevVal ? yHigh : yLow;
                    if (prevVal !== val) {
                      d += ` L ${x0} ${yPrev} L ${x0} ${y} L ${x1} ${y}`;
                    } else {
                      d += ` L ${x1} ${y}`;
                    }
                  }
                }
                return (
                  <g key={trace.key}>
                    <line
                      x1={0}
                      y1={yTop + rowH}
                      x2={totalW}
                      y2={yTop + rowH}
                      stroke="#111827"
                      strokeWidth={1}
                    />
                    <path d={d} fill="none" stroke={trace.color} strokeWidth={1.6} />
                  </g>
                );
              }

              // Multi-bit bus segments (merged contiguous identical values)
              const segments: Array<{ start: number; end: number; val: number }> = [];
              for (let i = 0; i < samples.length; i++) {
                const v = samples[i][trace.key] as number;
                if (segments.length === 0 || segments[segments.length - 1].val !== v) {
                  segments.push({ start: i, end: i + 1, val: v });
                } else {
                  segments[segments.length - 1].end = i + 1;
                }
              }

              return (
                <g key={trace.key}>
                  <line
                    x1={0}
                    y1={yTop + rowH}
                    x2={totalW}
                    y2={yTop + rowH}
                    stroke="#111827"
                    strokeWidth={1}
                  />
                  {segments.map((seg, si) => {
                    const x0 = seg.start * pxPerStep;
                    const x1 = seg.end * pxPerStep;
                    const w = x1 - x0;
                    const cut = Math.min(4, w / 4);
                    const path = `M ${x0} ${yMid} L ${x0 + cut} ${yHigh} L ${x1 - cut} ${yHigh} L ${x1} ${yMid} L ${x1 - cut} ${yLow} L ${x0 + cut} ${yLow} Z`;
                    const text =
                      trace.kind === 'hex'
                        ? formatHex(seg.val, state.config.dataWidth)
                        : ptrRadix === 'bin'
                        ? formatBin(seg.val, state.ptrWidth)
                        : String(seg.val);
                    const fits = w >= text.length * 6.5 + 8;
                    return (
                      <g key={si}>
                        <path
                          d={path}
                          fill={`${trace.color}18`}
                          stroke={trace.color}
                          strokeWidth={1.2}
                        />
                        {fits && (
                          <text
                            x={x0 + w / 2}
                            y={yMid + 3.5}
                            textAnchor="middle"
                            fill="#E2E8F0"
                            fontSize={10}
                          >
                            {text}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Active cursor line */}
            {activeSample && (
              <line
                x1={activeIdx * pxPerStep + pxPerStep / 2}
                y1={0}
                x2={activeIdx * pxPerStep + pxPerStep / 2}
                y2={headerH + visibleTraces.length * rowH}
                stroke="#F59E0B"
                strokeWidth={1.2}
                strokeDasharray="3 2"
              />
            )}
          </svg>
        </div>
      </div>
    </div>
  );
};
