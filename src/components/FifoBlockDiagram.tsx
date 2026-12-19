import React from 'react';
import {
  FifoState,
  formatBin,
  formatHex,
  invertTwoMsb,
} from '../sim/asyncFifoSim';

interface FifoBlockDiagramProps {
  state: FifoState;
}

export const FifoBlockDiagram: React.FC<FifoBlockDiagramProps> = ({ state }) => {
  const { config, ptrWidth, addrWidth } = state;
  const waddr = state.wbin & (config.fifoDepth - 1);
  const raddr = state.rbin & (config.fifoDepth - 1);
  const targetFullGray = invertTwoMsb(state.wq2Rptr, ptrWidth);
  const maxShownSlots = Math.min(config.fifoDepth, 16);
  const startSlot = config.fifoDepth > 16 ? Math.floor(raddr / 16) * 16 : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-slate-900">Dual-Clock Datapath &amp; CDC Synchronizers</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{config.dataWidth}-bit × {config.fifoDepth}-deep</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">PTR_WIDTH = {ptrWidth}</span>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 font-mono">
          <span className="text-blue-700 font-medium">
            wr_clk {(1000 / config.wrPeriodNs).toFixed(1)} MHz
          </span>
          <span className="text-teal-700 font-medium">
            rd_clk {(1000 / config.rdPeriodNs).toFixed(1)} MHz
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[780px] grid grid-cols-[1fr_210px_1fr] gap-0 items-stretch relative">
          {/* WRITE CLOCK DOMAIN */}
          <div className="border border-blue-200/80 bg-blue-50/30 rounded-l-lg p-3.5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-900">Write Clock Domain</span>
              <span className="text-[11px] font-mono text-blue-700">
                wr_rst_sync_n = {state.wrRstPipe[1]}
              </span>
            </div>

            {/* Pointers & Gray conversion */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className={`bg-white border rounded p-2.5 transition-colors duration-150 ${state.lastPulse.wrMem ? 'border-blue-500' : 'border-slate-200'}`}>
                <div className="text-[11px] text-slate-500 mb-1">Write Binary (wbin)</div>
                <div className="font-mono text-sm font-semibold text-slate-900">
                  {formatBin(state.wbin, ptrWidth)}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  addr={waddr} · wrap={(state.wbin >>> addrWidth) & 1}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-2.5">
                <div className="text-[11px] text-slate-500 mb-1">Write Gray (wgray)</div>
                <div className="font-mono text-sm font-semibold text-blue-700">
                  {formatBin(state.wgray, ptrWidth)}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  (wbin &gt;&gt; 1) ^ wbin
                </div>
              </div>
            </div>

            {/* Synced rptr receiver (2-FF) */}
            <div className={`bg-white border rounded p-2.5 transition-colors duration-150 ${state.lastPulse.syncR2W ? 'border-blue-500' : 'border-slate-200'}`}>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                <span>2-FF Sync: rgray → wr_clk</span>
                <span className="font-mono text-blue-700">u_sync_r2w</span>
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 font-mono text-xs">
                <div className="border border-slate-200 bg-slate-50 rounded px-2 py-1 text-center">
                  <div className="text-[10px] text-slate-500">wq1_rptr</div>
                  <div className="font-semibold text-slate-800">{formatBin(state.wq1Rptr, ptrWidth)}</div>
                </div>
                <span className="text-slate-400">→</span>
                <div className="border border-blue-200 bg-blue-50/50 rounded px-2 py-1 text-center">
                  <div className="text-[10px] text-blue-700">wq2_rptr</div>
                  <div className="font-semibold text-blue-900">{formatBin(state.wq2Rptr, ptrWidth)}</div>
                </div>
              </div>
            </div>

            {/* Full comparator */}
            <div className="bg-white border border-slate-200 rounded p-2.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Full Check (2-MSB Inverted)</span>
                <span className="font-mono text-slate-700">target={formatBin(targetFullGray, ptrWidth)}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono pt-1">
                <div className={state.full ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                  FULL: {state.full}
                </div>
                <div className={state.almostFull ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                  AF: {state.almostFull}
                </div>
                <div className="text-slate-800 text-right">
                  cnt={state.wrCount}
                </div>
              </div>
              {state.wrOverflow === 1 && (
                <div className="mt-1.5 text-[11px] font-mono font-semibold text-red-700">
                  ▲ wr_overflow pulsed — write blocked
                </div>
              )}
            </div>
          </div>

          {/* CENTER: DUAL-PORT MEMORY ARRAY (CDC BOUNDARY) */}
          <div className="border-y border-slate-300 bg-slate-50 p-3 flex flex-col justify-between relative">
            <div className="text-center pb-2 border-b border-dashed border-slate-300 mb-2">
              <div className="text-[11px] font-semibold text-slate-800">Dual-Clock RAM</div>
              <div className="text-[10px] font-mono text-slate-500">mem[0:{config.fifoDepth - 1}] · unreset</div>
            </div>

            <div className="space-y-1 flex-1 overflow-y-auto max-h-[210px] pr-0.5">
              {Array.from({ length: maxShownSlots }, (_, offset) => {
                const idx = startSlot + offset;
                const isWr = idx === waddr;
                const isRd = idx === raddr;
                const valid = state.memValid[idx];
                return (
                  <div
                    key={idx}
                    className={`flex items-center justify-between px-2 py-0.5 rounded font-mono text-[11px] border ${
                      valid
                        ? 'bg-white border-slate-300 text-slate-900'
                        : 'bg-slate-100/70 border-slate-200/70 text-slate-400'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <span className="text-slate-500 w-5">{idx}:</span>
                      <span className="font-medium">
                        {valid ? formatHex(state.mem[idx], config.dataWidth) : '··'}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 text-[10px] font-semibold">
                      {isWr && <span className="text-blue-700">W</span>}
                      {isRd && <span className="text-teal-700">R</span>}
                    </span>
                  </div>
                );
              })}
              {config.fifoDepth > 16 && (
                <div className="text-[10px] font-mono text-center text-slate-500 pt-1">
                  Showing slots {startSlot}–{startSlot + 15} of {config.fifoDepth}
                </div>
              )}
            </div>

            <div className="mt-2 pt-2 border-t border-dashed border-slate-300 flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>CDC Boundary</span>
              <span>true={state.refQueue.length}</span>
            </div>
          </div>

          {/* READ CLOCK DOMAIN */}
          <div className="border border-teal-200/80 bg-teal-50/30 rounded-r-lg p-3.5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-teal-900">Read Clock Domain</span>
              <span className="text-[11px] font-mono text-teal-700">
                rd_rst_sync_n = {state.rdRstPipe[1]}
              </span>
            </div>

            {/* Synced wptr receiver (2-FF) */}
            <div className={`bg-white border rounded p-2.5 transition-colors duration-150 ${state.lastPulse.syncW2R ? 'border-teal-500' : 'border-slate-200'}`}>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                <span>2-FF Sync: wgray → rd_clk</span>
                <span className="font-mono text-teal-700">u_sync_w2r</span>
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 font-mono text-xs">
                <div className="border border-slate-200 bg-slate-50 rounded px-2 py-1 text-center">
                  <div className="text-[10px] text-slate-500">rq1_wptr</div>
                  <div className="font-semibold text-slate-800">{formatBin(state.rq1Wptr, ptrWidth)}</div>
                </div>
                <span className="text-slate-400">→</span>
                <div className="border border-teal-200 bg-teal-50/50 rounded px-2 py-1 text-center">
                  <div className="text-[10px] text-teal-700">rq2_wptr</div>
                  <div className="font-semibold text-teal-900">{formatBin(state.rq2Wptr, ptrWidth)}</div>
                </div>
              </div>
            </div>

            {/* Pointers & Gray conversion */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className={`bg-white border rounded p-2.5 transition-colors duration-150 ${state.lastPulse.rdMem ? 'border-teal-500' : 'border-slate-200'}`}>
                <div className="text-[11px] text-slate-500 mb-1">Read Binary (rbin)</div>
                <div className="font-mono text-sm font-semibold text-slate-900">
                  {formatBin(state.rbin, ptrWidth)}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  addr={raddr} · wrap={(state.rbin >>> addrWidth) & 1}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-2.5">
                <div className="text-[11px] text-slate-500 mb-1">Read Gray (rgray)</div>
                <div className="font-mono text-sm font-semibold text-teal-700">
                  {formatBin(state.rgray, ptrWidth)}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  (rbin &gt;&gt; 1) ^ rbin
                </div>
              </div>
            </div>

            {/* Empty comparator & registered rd_data */}
            <div className="bg-white border border-slate-200 rounded p-2.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Empty Check (Exact Match)</span>
                <span className="font-mono text-slate-900">
                  rd_data = <span className="font-semibold">{formatHex(state.rdData, config.dataWidth)}</span>
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono pt-1">
                <div className={state.empty ? 'text-teal-700 font-semibold' : 'text-slate-500'}>
                  EMPTY: {state.empty}
                </div>
                <div className={state.almostEmpty ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                  AE: {state.almostEmpty}
                </div>
                <div className="text-slate-800 text-right">
                  cnt={state.rdCount}
                </div>
              </div>
              {state.rdUnderflow === 1 && (
                <div className="mt-1.5 text-[11px] font-mono font-semibold text-red-700">
                  ▲ rd_underflow pulsed — read blocked
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
