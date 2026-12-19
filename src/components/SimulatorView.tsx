import React, { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, SkipForward, ArrowRight, Shuffle } from 'lucide-react';
import {
  assertReset,
  createFifoState,
  FifoConfig,
  FifoState,
  formatHex,
  releaseReset,
  stepEvent,
  stepUntilRdPosedge,
  stepUntilWrPosedge,
} from '../sim/asyncFifoSim';
import { FifoBlockDiagram } from './FifoBlockDiagram';
import { WaveformViewer } from './WaveformViewer';

interface SimulatorViewProps {
  state: FifoState;
  setState: React.Dispatch<React.SetStateAction<FifoState>>;
}

export const SimulatorView: React.FC<SimulatorViewProps> = ({ state, setState }) => {
  const [running, setRunning] = useState(false);
  const [autoInc, setAutoInc] = useState(true);
  const [hexInput, setHexInput] = useState('A5');
  const [draftConfig, setDraftConfig] = useState<FifoConfig>(state.config);

  useEffect(() => {
    setDraftConfig(state.config);
  }, [state.config]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setState((prev) => stepEvent(prev));
    }, 180);
    return () => window.clearInterval(timer);
  }, [running, setState]);

  const parseHexInput = (raw: string, width: number): number => {
    const cleaned = raw.replace(/^0x/i, '').replace(/[^0-9a-f]/gi, '');
    const val = cleaned ? parseInt(cleaned, 16) : 0;
    const mask = width === 32 ? 0xffffffff : (1 << width) - 1;
    return (val & mask) >>> 0;
  };

  const applyConfig = () => {
    setRunning(false);
    const clampedAf = Math.max(0, Math.min(draftConfig.fifoDepth - 1, draftConfig.almostFullMargin));
    const clampedAe = Math.max(0, Math.min(draftConfig.fifoDepth - 1, draftConfig.almostEmptyMargin));
    setState(
      createFifoState({
        ...draftConfig,
        almostFullMargin: clampedAf,
        almostEmptyMargin: clampedAe,
      })
    );
  };

  const handleWritePulse = () => {
    const word = parseHexInput(hexInput, state.config.dataWidth);
    setState((prev) => {
      let next = { ...prev, wrEn: 1, wrData: word };
      next = stepUntilWrPosedge(next);
      return { ...next, wrEn: prev.wrEn };
    });
    if (autoInc) {
      const mask = state.config.dataWidth === 32 ? 0xffffffff : (1 << state.config.dataWidth) - 1;
      const nextWord = ((word + 1) & mask) >>> 0;
      const digits = Math.max(1, Math.ceil(state.config.dataWidth / 4));
      setHexInput(nextWord.toString(16).toUpperCase().padStart(digits, '0'));
    }
  };

  const handleReadPulse = () => {
    setState((prev) => {
      let next = { ...prev, rdEn: 1 };
      next = stepUntilRdPosedge(next);
      return { ...next, rdEn: prev.rdEn };
    });
  };

  const handleFillBurst = () => {
    setRunning(false);
    setState((prev) => {
      let curr = prev;
      let val = parseHexInput(hexInput, curr.config.dataWidth);
      const mask = curr.config.dataWidth === 32 ? 0xffffffff : (1 << curr.config.dataWidth) - 1;
      for (let i = 0; i < curr.config.fifoDepth; i++) {
        if (curr.full === 1) break;
        curr = { ...curr, wrEn: 1, wrData: val };
        curr = stepUntilWrPosedge(curr);
        val = ((val + 1) & mask) >>> 0;
      }
      return { ...curr, wrEn: 0 };
    });
  };

  const handleDrainBurst = () => {
    setRunning(false);
    setState((prev) => {
      let curr = prev;
      for (let i = 0; i < curr.config.fifoDepth + 6; i++) {
        if (curr.refQueue.length === 0 && curr.empty === 1) break;
        curr = { ...curr, rdEn: curr.empty === 0 ? 1 : 0 };
        curr = stepUntilRdPosedge(curr);
      }
      return { ...curr, rdEn: 0 };
    });
  };

  const handleResetToggle = () => {
    if (state.wrRstN === 1 || state.rdRstN === 1) {
      setState((prev) => assertReset(prev, true, true));
    } else {
      setState((prev) => releaseReset(prev));
    }
  };

  const handleMidOpReset = () => {
    setRunning(false);
    setState((prev) => {
      let curr = assertReset(prev, true, true);
      curr = stepUntilWrPosedge(curr);
      curr = stepUntilRdPosedge(curr);
      curr = releaseReset(curr);
      curr = stepUntilWrPosedge(curr);
      curr = stepUntilWrPosedge(curr);
      curr = stepUntilRdPosedge(curr);
      curr = stepUntilRdPosedge(curr);
      return curr;
    });
  };

  const wrMhz = (1000 / state.config.wrPeriodNs).toFixed(1);
  const rdMhz = (1000 / state.config.rdPeriodNs).toFixed(1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6 items-start">
      {/* LEFT CONTROL COLUMN */}
      <aside className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 lg:sticky lg:top-6">
        {/* Signal Stimulus */}
        <div className="p-4 space-y-3">
          <h2 className="text-xs font-semibold text-slate-900">Signal Stimulus</h2>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="wr-data-hex" className="text-xs text-slate-600">
                wr_data (Hex, {state.config.dataWidth}-bit)
              </label>
              <button
                type="button"
                onClick={() => {
                  const maxVal = state.config.dataWidth === 32 ? 0xffffff : (1 << state.config.dataWidth) - 1;
                  const rnd = Math.floor(Math.random() * maxVal);
                  const digits = Math.max(1, Math.ceil(state.config.dataWidth / 4));
                  setHexInput(rnd.toString(16).toUpperCase().padStart(digits, '0'));
                }}
                className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Shuffle className="w-3 h-3" />
                Random
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="wr-data-hex"
                type="text"
                value={hexInput}
                onChange={(e) => setHexInput(e.target.value.toUpperCase())}
                className="w-full px-2.5 py-1.5 font-mono text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                placeholder="A5"
              />
              <label className="flex items-center gap-1.5 text-[11px] text-slate-600 whitespace-nowrap shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoInc}
                  onChange={(e) => setAutoInc(e.target.checked)}
                  className="rounded border-slate-300"
                />
                +1
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleWritePulse}
              className="px-3 py-2 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Write 1 Word
            </button>
            <button
              type="button"
              onClick={handleReadPulse}
              className="px-3 py-2 text-xs font-medium text-white bg-teal-600 rounded hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Read 1 Word
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, wrEn: p.wrEn ? 0 : 1, wrData: parseHexInput(hexInput, p.config.dataWidth) }))}
              className={`px-2.5 py-1.5 rounded border font-mono text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.wrEn
                  ? 'bg-blue-50 border-blue-500 text-blue-800 font-semibold'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              wr_en: {state.wrEn}
            </button>
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, rdEn: p.rdEn ? 0 : 1 }))}
              className={`px-2.5 py-1.5 rounded border font-mono text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.rdEn
                  ? 'bg-teal-50 border-teal-500 text-teal-800 font-semibold'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              rd_en: {state.rdEn}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleFillBurst}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fill FIFO
            </button>
            <button
              type="button"
              onClick={handleDrainBurst}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Drain FIFO
            </button>
          </div>
        </div>

        {/* Clock Stepping & Reset */}
        <div className="p-4 space-y-2.5">
          <h2 className="text-xs font-semibold text-slate-900">Clock &amp; Reset Control</h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                running
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {running ? 'Pause' : 'Auto-Run'}
            </button>
            <button
              type="button"
              onClick={() => setState((p) => stepEvent(p))}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Next Edge
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setState((p) => stepUntilWrPosedge(p))}
              className="px-2.5 py-1.5 text-[11px] font-mono text-blue-800 bg-blue-50/70 border border-blue-200 rounded hover:bg-blue-100/70 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Step wr_clk ↑
            </button>
            <button
              type="button"
              onClick={() => setState((p) => stepUntilRdPosedge(p))}
              className="px-2.5 py-1.5 text-[11px] font-mono text-teal-800 bg-teal-50/70 border border-teal-200 rounded hover:bg-teal-100/70 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Step rd_clk ↑
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleResetToggle}
              className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.wrRstN === 0
                  ? 'bg-amber-100 border-amber-500 text-amber-900'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {state.wrRstN === 0 ? 'Release rst_n' : 'Assert rst_n=0'}
            </button>
            <button
              type="button"
              onClick={handleMidOpReset}
              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset Pulse
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setState(createFifoState(state.config));
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs text-slate-600 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear Simulation Trace
          </button>
        </div>

        {/* Parameters */}
        <div className="p-4 space-y-3">
          <h2 className="text-xs font-semibold text-slate-900">FIFO &amp; Clock Parameters</h2>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cfg-dw" className="block text-[11px] text-slate-600 mb-1">
                DATA_WIDTH
              </label>
              <select
                id="cfg-dw"
                value={draftConfig.dataWidth}
                onChange={(e) =>
                  setDraftConfig((c) => ({ ...c, dataWidth: Number(e.target.value) as FifoConfig['dataWidth'] }))
                }
                className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded bg-white"
              >
                {[4, 8, 16, 32].map((w) => (
                  <option key={w} value={w}>{w} bit</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cfg-fd" className="block text-[11px] text-slate-600 mb-1">
                FIFO_DEPTH
              </label>
              <select
                id="cfg-fd"
                value={draftConfig.fifoDepth}
                onChange={(e) =>
                  setDraftConfig((c) => ({ ...c, fifoDepth: Number(e.target.value) as FifoConfig['fifoDepth'] }))
                }
                className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded bg-white"
              >
                {[4, 8, 16, 32, 64].map((d) => (
                  <option key={d} value={d}>{d} words</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="wr-period" className="text-slate-600">wr_clk period</label>
              <span className="font-mono text-blue-700 font-medium">
                {draftConfig.wrPeriodNs} ns ({(1000 / draftConfig.wrPeriodNs).toFixed(1)} MHz)
              </span>
            </div>
            <input
              id="wr-period"
              type="range"
              min={4}
              max={40}
              step={1}
              value={draftConfig.wrPeriodNs}
              onChange={(e) => setDraftConfig((c) => ({ ...c, wrPeriodNs: Number(e.target.value) }))}
              className="w-full accent-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="rd-period" className="text-slate-600">rd_clk period</label>
              <span className="font-mono text-teal-700 font-medium">
                {draftConfig.rdPeriodNs} ns ({(1000 / draftConfig.rdPeriodNs).toFixed(1)} MHz)
              </span>
            </div>
            <input
              id="rd-period"
              type="range"
              min={4}
              max={40}
              step={1}
              value={draftConfig.rdPeriodNs}
              onChange={(e) => setDraftConfig((c) => ({ ...c, rdPeriodNs: Number(e.target.value) }))}
              className="w-full accent-teal-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="rd-phase" className="text-slate-600">rd_clk phase offset</label>
              <span className="font-mono text-slate-700">{draftConfig.rdPhaseOffsetNs} ns</span>
            </div>
            <input
              id="rd-phase"
              type="range"
              min={0.5}
              max={15}
              step={0.5}
              value={draftConfig.rdPhaseOffsetNs}
              onChange={(e) => setDraftConfig((c) => ({ ...c, rdPhaseOffsetNs: Number(e.target.value) }))}
              className="w-full accent-slate-700"
            />
          </div>

          <button
            type="button"
            onClick={applyConfig}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Apply Parameters &amp; Reset
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* RIGHT PRIMARY STAGE */}
      <div className="min-w-0 space-y-5">
        {/* Compact Tabular Readout Strip */}
        <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-3.5">
            <div className="text-[11px] text-slate-500">Simulation Time</div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-900">
              {state.timeNs.toFixed(1)}
              <span className="text-xs font-normal text-slate-500 ml-1">ns</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              {wrMhz} / {rdMhz} MHz
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11px] text-slate-500">Occupancy (True / Local)</div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-900">
              {state.refQueue.length}
              <span className="text-xs font-normal text-slate-500 ml-1">/ {state.config.fifoDepth}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              wr_cnt={state.wrCount} · rd_cnt={state.rdCount}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11px] text-slate-500">Status Flags</div>
            <div className="mt-1 font-mono text-sm font-semibold flex flex-wrap gap-x-2.5 gap-y-0.5">
              <span className={state.full ? 'text-red-700' : 'text-slate-400'}>
                {state.full ? '● FULL' : 'FULL=0'}
              </span>
              <span className={state.empty ? 'text-teal-700' : 'text-slate-400'}>
                {state.empty ? '● EMPTY' : 'EMPTY=0'}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              AF={state.almostFull} · AE={state.almostEmpty} · OVF={state.overflowCount} · UDF={state.underflowCount}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11px] text-slate-500">Live Scoreboard</div>
            <div className="mt-1 font-mono text-lg font-semibold">
              <span className="text-emerald-700">{state.sbPass}</span>
              <span className="text-slate-400 mx-1 text-sm">/</span>
              <span className={state.sbFail > 0 ? 'text-red-700' : 'text-slate-400'}>{state.sbFail}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              pass / fail · last rd {formatHex(state.rdData, state.config.dataWidth)}
            </div>
          </div>
        </div>

        {/* Interactive Block Diagram */}
        <FifoBlockDiagram state={state} />

        {/* Live Waveform Viewer */}
        <WaveformViewer state={state} compact={false} />

        {/* Recent Event Log */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Cycle Event Log</span>
            <span className="text-[11px] font-mono text-slate-500">
              {state.totalWrites} writes · {state.totalReads} reads
            </span>
          </div>
          <div className="max-h-[180px] overflow-y-auto divide-y divide-slate-100 font-mono text-[11px]">
            {state.logs.length === 0 ? (
              <div className="p-4 text-slate-500">No events recorded yet.</div>
            ) : (
              state.logs.slice(0, 24).map((log) => (
                <div key={log.id} className="px-4 py-1.5 flex items-center gap-3">
                  <span className="text-slate-400 w-14 shrink-0 text-right">{log.timeNs.toFixed(1)}ns</span>
                  <span
                    className={`w-8 shrink-0 font-semibold ${
                      log.domain === 'WR'
                        ? 'text-blue-700'
                        : log.domain === 'RD'
                        ? 'text-teal-700'
                        : log.domain === 'SB'
                        ? 'text-red-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {log.domain}
                  </span>
                  <span
                    className={
                      log.severity === 'error'
                        ? 'text-red-700 font-medium'
                        : log.severity === 'pass'
                        ? 'text-emerald-700'
                        : log.severity === 'warn'
                        ? 'text-amber-800'
                        : 'text-slate-700'
                    }
                  >
                    {log.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
