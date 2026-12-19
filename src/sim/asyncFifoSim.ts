/**
 * Cycle-accurate event-driven Async FIFO simulation engine.
 * Models exact non-blocking RTL semantics matching /ASYNCHRONOUS-FIFO/rtl/async_fifo.sv:
 *  - Independent wr_clk and rd_clk periods & phase offset
 *  - Async-assert, 2-FF sync-deassert reset synchronizers per domain
 *  - Binary-to-Gray conversion, 2-FF CDC synchronizers, Gray-to-Binary conversion
 *  - Two-MSB inverted Gray full detection, exact Gray empty detection
 *  - Registered synchronous read output (1 rd_clk latency)
 *  - Overflow / underflow protection & conservative local occupancy
 */

export interface FifoConfig {
  dataWidth: 4 | 8 | 16 | 32;
  fifoDepth: 4 | 8 | 16 | 32 | 64;
  almostFullMargin: number;
  almostEmptyMargin: number;
  wrPeriodNs: number;
  rdPeriodNs: number;
  rdPhaseOffsetNs: number;
}

export interface WaveSample {
  timeNs: number;
  wrClk: number;
  rdClk: number;
  wrRstN: number;
  rdRstN: number;
  wrRstSyncN: number;
  rdRstSyncN: number;
  wrEn: number;
  rdEn: number;
  wrData: number;
  rdData: number;
  wbin: number;
  wgray: number;
  wq1Rptr: number;
  wq2Rptr: number;
  rbin: number;
  rgray: number;
  rq1Wptr: number;
  rq2Wptr: number;
  full: number;
  almostFull: number;
  wrOverflow: number;
  empty: number;
  almostEmpty: number;
  rdUnderflow: number;
  wrCount: number;
  rdCount: number;
  eventLabel?: string;
}

export interface FifoEventLog {
  id: number;
  timeNs: number;
  domain: 'WR' | 'RD' | 'RST' | 'SB';
  message: string;
  severity: 'info' | 'warn' | 'error' | 'pass';
}

export interface FifoState {
  config: FifoConfig;
  addrWidth: number;
  ptrWidth: number;
  ptrMask: number;
  dataMask: number;
  timeNs: number;

  // Clocks & next transition timestamps
  wrClk: number;
  rdClk: number;
  nextWrEdgeNs: number;
  nextRdEdgeNs: number;

  // External inputs
  wrRstN: number;
  rdRstN: number;
  wrEn: number;
  rdEn: number;
  wrData: number;

  // Internal 2-FF reset synchronizers (MSB is sync output)
  wrRstPipe: [number, number];
  rdRstPipe: [number, number];

  // Write domain registers
  wbin: number;
  wgray: number;
  wq1Rptr: number;
  wq2Rptr: number;
  full: number;
  almostFull: number;
  wrOverflow: number;
  wrCount: number;

  // Read domain registers
  rbin: number;
  rgray: number;
  rq1Wptr: number;
  rq2Wptr: number;
  rdData: number;
  empty: number;
  almostEmpty: number;
  rdUnderflow: number;
  rdCount: number;

  // Storage array (unreset, matching BRAM inference semantics)
  mem: number[];
  memValid: boolean[];

  // Scoreboard tracking
  refQueue: number[];
  sbPass: number;
  sbFail: number;
  totalWrites: number;
  totalReads: number;
  overflowCount: number;
  underflowCount: number;

  // Waveform history & event log
  waves: WaveSample[];
  logs: FifoEventLog[];
  nextLogId: number;
  lastPulse: {
    wrMem: boolean;
    rdMem: boolean;
    syncW2R: boolean;
    syncR2W: boolean;
  };
}

export const DEFAULT_CONFIG: FifoConfig = {
  dataWidth: 8,
  fifoDepth: 8,
  almostFullMargin: 2,
  almostEmptyMargin: 2,
  wrPeriodNs: 10,
  rdPeriodNs: 17,
  rdPhaseOffsetNs: 3,
};

export function binToGray(b: number): number {
  return ((b >>> 1) ^ b) >>> 0;
}

export function grayToBin(g: number, width: number): number {
  let b = g & (1 << (width - 1));
  for (let i = width - 2; i >= 0; i--) {
    const prev = (b >>> (i + 1)) & 1;
    const gi = (g >>> i) & 1;
    b |= (prev ^ gi) << i;
  }
  return b >>> 0;
}

export function formatBin(val: number, width: number): string {
  return (val >>> 0).toString(2).padStart(width, '0');
}

export function formatHex(val: number, dataWidth: number): string {
  const digits = Math.max(1, Math.ceil(dataWidth / 4));
  return '0x' + (val >>> 0).toString(16).toUpperCase().padStart(digits, '0');
}

export function invertTwoMsb(grayVal: number, ptrWidth: number): number {
  const maskTwoMsb = ((1 << (ptrWidth - 1)) | (1 << (ptrWidth - 2))) >>> 0;
  return (grayVal ^ maskTwoMsb) >>> 0;
}

function captureSample(s: FifoState, eventLabel?: string): WaveSample {
  return {
    timeNs: Number(s.timeNs.toFixed(3)),
    wrClk: s.wrClk,
    rdClk: s.rdClk,
    wrRstN: s.wrRstN,
    rdRstN: s.rdRstN,
    wrRstSyncN: s.wrRstPipe[1],
    rdRstSyncN: s.rdRstPipe[1],
    wrEn: s.wrEn,
    rdEn: s.rdEn,
    wrData: s.wrData,
    rdData: s.rdData,
    wbin: s.wbin,
    wgray: s.wgray,
    wq1Rptr: s.wq1Rptr,
    wq2Rptr: s.wq2Rptr,
    rbin: s.rbin,
    rgray: s.rgray,
    rq1Wptr: s.rq1Wptr,
    rq2Wptr: s.rq2Wptr,
    full: s.full,
    almostFull: s.almostFull,
    wrOverflow: s.wrOverflow,
    empty: s.empty,
    almostEmpty: s.almostEmpty,
    rdUnderflow: s.rdUnderflow,
    wrCount: s.wrCount,
    rdCount: s.rdCount,
    eventLabel,
  };
}

function pushLog(
  s: FifoState,
  domain: FifoEventLog['domain'],
  message: string,
  severity: FifoEventLog['severity'] = 'info'
) {
  s.logs.unshift({
    id: s.nextLogId++,
    timeNs: Number(s.timeNs.toFixed(2)),
    domain,
    message,
    severity,
  });
  if (s.logs.length > 80) {
    s.logs.length = 80;
  }
}

function pushWave(s: FifoState, eventLabel?: string) {
  s.waves.push(captureSample(s, eventLabel));
  if (s.waves.length > 260) {
    s.waves.shift();
  }
}

export function createFifoState(config: FifoConfig): FifoState {
  const addrWidth = Math.log2(config.fifoDepth);
  const ptrWidth = addrWidth + 1;
  const ptrMask = (1 << ptrWidth) - 1;
  const dataMask = config.dataWidth === 32 ? 0xffffffff : (1 << config.dataWidth) - 1;

  const state: FifoState = {
    config: { ...config },
    addrWidth,
    ptrWidth,
    ptrMask,
    dataMask,
    timeNs: 0,
    wrClk: 0,
    rdClk: 0,
    nextWrEdgeNs: config.wrPeriodNs / 2,
    nextRdEdgeNs: Math.max(0.5, config.rdPhaseOffsetNs),
    wrRstN: 1,
    rdRstN: 1,
    wrEn: 0,
    rdEn: 0,
    wrData: 0x00,
    wrRstPipe: [1, 1],
    rdRstPipe: [1, 1],
    wbin: 0,
    wgray: 0,
    wq1Rptr: 0,
    wq2Rptr: 0,
    full: 0,
    almostFull: 0,
    wrOverflow: 0,
    wrCount: 0,
    rbin: 0,
    rgray: 0,
    rq1Wptr: 0,
    rq2Wptr: 0,
    rdData: 0,
    empty: 1,
    almostEmpty: 1,
    rdUnderflow: 0,
    rdCount: 0,
    mem: new Array(config.fifoDepth).fill(0),
    memValid: new Array(config.fifoDepth).fill(false),
    refQueue: [],
    sbPass: 0,
    sbFail: 0,
    totalWrites: 0,
    totalReads: 0,
    overflowCount: 0,
    underflowCount: 0,
    waves: [],
    logs: [],
    nextLogId: 1,
    lastPulse: {
      wrMem: false,
      rdMem: false,
      syncW2R: false,
      syncR2W: false,
    },
  };

  pushWave(state, 'init');
  pushLog(
    state,
    'RST',
    `Initialized ${config.dataWidth}-bit × ${config.fifoDepth}-deep FIFO (PTR_WIDTH=${ptrWidth})`,
    'info'
  );
  return state;
}

export function cloneState(s: FifoState): FifoState {
  return {
    ...s,
    config: { ...s.config },
    wrRstPipe: [s.wrRstPipe[0], s.wrRstPipe[1]],
    rdRstPipe: [s.rdRstPipe[0], s.rdRstPipe[1]],
    mem: [...s.mem],
    memValid: [...s.memValid],
    refQueue: [...s.refQueue],
    waves: [...s.waves],
    logs: [...s.logs],
    lastPulse: { ...s.lastPulse },
  };
}

/**
 * Immediately asserts asynchronous active-low reset in both domains.
 * Matches `always_ff @(posedge clk or negedge rst_n_async)`.
 */
export function assertReset(s: FifoState, wrAssert = true, rdAssert = true): FifoState {
  const next = cloneState(s);
  if (wrAssert) {
    next.wrRstN = 0;
    next.wrRstPipe = [0, 0];
    next.wbin = 0;
    next.wgray = 0;
    next.wq1Rptr = 0;
    next.wq2Rptr = 0;
    next.full = 0;
    next.almostFull = 0;
    next.wrOverflow = 0;
    next.wrCount = 0;
  }
  if (rdAssert) {
    next.rdRstN = 0;
    next.rdRstPipe = [0, 0];
    next.rbin = 0;
    next.rgray = 0;
    next.rq1Wptr = 0;
    next.rq2Wptr = 0;
    next.rdData = 0;
    next.empty = 1;
    next.almostEmpty = 1;
    next.rdUnderflow = 0;
    next.rdCount = 0;
  }
  if (wrAssert || rdAssert) {
    next.refQueue = [];
    next.memValid = new Array(next.config.fifoDepth).fill(false);
    pushWave(next, 'async_rst');
    pushLog(next, 'RST', 'Async reset asserted (pointers & flags cleared immediately)', 'warn');
  }
  return next;
}

/**
 * Releases external reset; internal 2-FF reset_sync bridges deassert synchronously
 * on the second rising edge of each clock domain.
 */
export function releaseReset(s: FifoState): FifoState {
  const next = cloneState(s);
  next.wrRstN = 1;
  next.rdRstN = 1;
  pushWave(next, 'rst_release');
  pushLog(next, 'RST', 'External reset released (awaiting 2-FF sync deassertion per domain)', 'info');
  return next;
}

/**
 * Advances simulation to the next clock edge (handling simultaneous wr_clk/rd_clk
 * edges with true non-blocking pre-edge capture semantics).
 */
export function stepEvent(s: FifoState): FifoState {
  const next = cloneState(s);
  const eps = 1e-7;
  const tWr = next.nextWrEdgeNs;
  const tRd = next.nextRdEdgeNs;
  const hitWr = tWr <= tRd + eps;
  const hitRd = tRd <= tWr + eps;

  next.timeNs = Math.min(tWr, tRd);
  next.lastPulse = { wrMem: false, rdMem: false, syncW2R: false, syncR2W: false };

  // Pre-edge snapshot for true non-blocking semantics across simultaneous edges
  const pre = {
    wbin: next.wbin,
    wgray: next.wgray,
    wq1Rptr: next.wq1Rptr,
    wq2Rptr: next.wq2Rptr,
    full: next.full,
    wrRstSyncN: next.wrRstPipe[1],
    rbin: next.rbin,
    rgray: next.rgray,
    rq1Wptr: next.rq1Wptr,
    rq2Wptr: next.rq2Wptr,
    empty: next.empty,
    rdRstSyncN: next.rdRstPipe[1],
    memSnap: [...next.mem],
  };

  let eventTag: string | undefined;

  if (hitWr) {
    next.wrClk = next.wrClk === 0 ? 1 : 0;
    next.nextWrEdgeNs = next.timeNs + next.config.wrPeriodNs / 2;

    if (next.wrClk === 1) {
      // Rising edge of wr_clk
      // 1. Update reset bridge
      const oldWrRstPipe0 = next.wrRstPipe[0];
      if (next.wrRstN === 0) {
        next.wrRstPipe = [0, 0];
      } else {
        next.wrRstPipe = [1, oldWrRstPipe0];
      }

      if (next.wrRstPipe[1] === 0) {
        // Held in domain reset
        next.wbin = 0;
        next.wgray = 0;
        next.wq1Rptr = 0;
        next.wq2Rptr = 0;
        next.full = 0;
        next.almostFull = 0;
        next.wrOverflow = 0;
        next.wrCount = 0;
        eventTag = 'wr_rst';
      } else if (pre.wrRstSyncN === 1) {
        // Normal write-domain operation
        const wrFire = next.wrEn === 1 && pre.full === 0;
        const overflow = next.wrEn === 1 && pre.full === 1;

        if (wrFire) {
          const waddr = pre.wbin & (next.config.fifoDepth - 1);
          const maskedData = next.wrData & next.dataMask;
          next.mem[waddr] = maskedData;
          next.memValid[waddr] = true;
          next.refQueue.push(maskedData);
          next.totalWrites++;
          next.lastPulse.wrMem = true;
          eventTag = `WR ${formatHex(maskedData, next.config.dataWidth)}`;
          pushLog(
            next,
            'WR',
            `Write mem[${waddr}] <= ${formatHex(maskedData, next.config.dataWidth)} (wbin ${pre.wbin}->${(pre.wbin + 1) & next.ptrMask})`,
            'info'
          );
        } else if (overflow) {
          next.overflowCount++;
          eventTag = 'OVF';
          pushLog(
            next,
            'WR',
            `Overflow blocked: wr_en=1 while full=1 (wr_data ${formatHex(next.wrData, next.config.dataWidth)} dropped)`,
            'error'
          );
        }

        const wbinNext = (pre.wbin + (wrFire ? 1 : 0)) & next.ptrMask;
        const wgrayNext = binToGray(wbinNext);

        // 2-FF synchronizer rgray -> wr_clk
        if (pre.rgray !== pre.wq1Rptr || pre.wq1Rptr !== pre.wq2Rptr) {
          next.lastPulse.syncR2W = true;
        }
        next.wq1Rptr = pre.rgray;
        next.wq2Rptr = pre.wq1Rptr;

        // Next full check uses pre.wq2Rptr (matching Verilog RHS non-blocking semantics)
        const targetFullGray = invertTwoMsb(pre.wq2Rptr, next.ptrWidth);
        const wfullVal = wgrayNext === targetFullGray ? 1 : 0;

        // Local conservative occupancy
        const wq2Rbin = grayToBin(pre.wq2Rptr, next.ptrWidth);
        const wrCountNext = (wbinNext - wq2Rbin) & next.ptrMask;
        const afVal =
          wrCountNext >= next.config.fifoDepth - next.config.almostFullMargin ? 1 : 0;

        next.wbin = wbinNext;
        next.wgray = wgrayNext;
        next.full = wfullVal;
        next.almostFull = afVal;
        next.wrOverflow = overflow ? 1 : 0;
        next.wrCount = wrCountNext;
      }
    }
  }

  if (hitRd) {
    next.rdClk = next.rdClk === 0 ? 1 : 0;
    next.nextRdEdgeNs = next.timeNs + next.config.rdPeriodNs / 2;

    if (next.rdClk === 1) {
      // Rising edge of rd_clk
      const oldRdRstPipe0 = next.rdRstPipe[0];
      if (next.rdRstN === 0) {
        next.rdRstPipe = [0, 0];
      } else {
        next.rdRstPipe = [1, oldRdRstPipe0];
      }

      if (next.rdRstPipe[1] === 0) {
        next.rbin = 0;
        next.rgray = 0;
        next.rq1Wptr = 0;
        next.rq2Wptr = 0;
        next.rdData = 0;
        next.empty = 1;
        next.almostEmpty = 1;
        next.rdUnderflow = 0;
        next.rdCount = 0;
        eventTag = eventTag ? `${eventTag}|rd_rst` : 'rd_rst';
      } else if (pre.rdRstSyncN === 1) {
        const rdFire = next.rdEn === 1 && pre.empty === 0;
        const underflow = next.rdEn === 1 && pre.empty === 1;

        if (rdFire) {
          const raddr = pre.rbin & (next.config.fifoDepth - 1);
          const got = pre.memSnap[raddr] & next.dataMask;
          next.rdData = got;
          next.memValid[raddr] = false;
          next.totalReads++;
          next.lastPulse.rdMem = true;

          // Scoreboard check
          if (next.refQueue.length === 0) {
            next.sbFail++;
            pushLog(
              next,
              'SB',
              `FAIL: unexpected read ${formatHex(got, next.config.dataWidth)} with empty scoreboard`,
              'error'
            );
          } else {
            const expected = next.refQueue.shift()!;
            if (got === expected) {
              next.sbPass++;
              pushLog(
                next,
                'RD',
                `Read mem[${raddr}] -> ${formatHex(got, next.config.dataWidth)} (SB PASS)`,
                'pass'
              );
            } else {
              next.sbFail++;
              pushLog(
                next,
                'SB',
                `FAIL: expected ${formatHex(expected, next.config.dataWidth)}, got ${formatHex(got, next.config.dataWidth)}`,
                'error'
              );
            }
          }
          eventTag = eventTag
            ? `${eventTag}|RD ${formatHex(got, next.config.dataWidth)}`
            : `RD ${formatHex(got, next.config.dataWidth)}`;
        } else if (underflow) {
          next.underflowCount++;
          eventTag = eventTag ? `${eventTag}|UDF` : 'UDF';
          pushLog(next, 'RD', 'Underflow blocked: rd_en=1 while empty=1', 'error');
        }

        const rbinNext = (pre.rbin + (rdFire ? 1 : 0)) & next.ptrMask;
        const rgrayNext = binToGray(rbinNext);

        // 2-FF synchronizer wgray -> rd_clk
        if (pre.wgray !== pre.rq1Wptr || pre.rq1Wptr !== pre.rq2Wptr) {
          next.lastPulse.syncW2R = true;
        }
        next.rq1Wptr = pre.wgray;
        next.rq2Wptr = pre.rq1Wptr;

        const remptyVal = rgrayNext === pre.rq2Wptr ? 1 : 0;

        // Conservative read-domain occupancy
        const rq2Wbin = grayToBin(pre.rq2Wptr, next.ptrWidth);
        const rdCountNext = (rq2Wbin - rbinNext) & next.ptrMask;
        const aeVal = rdCountNext <= next.config.almostEmptyMargin ? 1 : 0;

        next.rbin = rbinNext;
        next.rgray = rgrayNext;
        next.empty = remptyVal;
        next.almostEmpty = aeVal;
        next.rdUnderflow = underflow ? 1 : 0;
        next.rdCount = rdCountNext;
      }
    }
  }

  pushWave(next, eventTag);
  return next;
}

export function stepUntilWrPosedge(s: FifoState): FifoState {
  let curr = s;
  for (let i = 0; i < 64; i++) {
    const prevClk = curr.wrClk;
    curr = stepEvent(curr);
    if (prevClk === 0 && curr.wrClk === 1) return curr;
  }
  return curr;
}

export function stepUntilRdPosedge(s: FifoState): FifoState {
  let curr = s;
  for (let i = 0; i < 64; i++) {
    const prevClk = curr.rdClk;
    curr = stepEvent(curr);
    if (prevClk === 0 && curr.rdClk === 1) return curr;
  }
  return curr;
}

/** Export captured waveform trace in genuine IEEE 1364 VCD format for GTKWave */
export function exportToVcd(s: FifoState): string {
  const { dataWidth } = s.config;
  const ptrW = s.ptrWidth;
  const lines: string[] = [
    '$date',
    `  ${new Date().toISOString()}`,
    '$end',
    '$version',
    '  Async FIFO Studio Cycle-Accurate Simulator',
    '$end',
    '$timescale 1ps $end',
    '$scope module async_fifo_tb $end',
    '$var wire 1 ! wr_clk $end',
    '$var wire 1 " rd_clk $end',
    '$var wire 1 # wr_rst_n $end',
    '$var wire 1 $ rd_rst_n $end',
    '$var wire 1 % wr_en $end',
    '$var wire 1 & rd_en $end',
    `$var wire ${dataWidth} ' wr_data [${dataWidth - 1}:0] $end`,
    `$var wire ${dataWidth} ( rd_data [${dataWidth - 1}:0] $end`,
    `$var wire ${ptrW} ) wbin [${ptrW - 1}:0] $end`,
    `$var wire ${ptrW} * wgray [${ptrW - 1}:0] $end`,
    `$var wire ${ptrW} + wq2_rptr [${ptrW - 1}:0] $end`,
    `$var wire ${ptrW} , rbin [${ptrW - 1}:0] $end`,
    `$var wire ${ptrW} - rgray [${ptrW - 1}:0] $end`,
    `$var wire ${ptrW} . rq2_wptr [${ptrW - 1}:0] $end`,
    '$var wire 1 / full $end',
    '$var wire 1 0 almost_full $end',
    '$var wire 1 1 wr_overflow $end',
    '$var wire 1 2 empty $end',
    '$var wire 1 3 almost_empty $end',
    '$var wire 1 4 rd_underflow $end',
    '$upscope $end',
    '$enddefinitions $end',
  ];

  for (const w of s.waves) {
    const tps = Math.round(w.timeNs * 1000);
    lines.push(`#${tps}`);
    lines.push(`${w.wrClk}!`);
    lines.push(`${w.rdClk}"`);
    lines.push(`${w.wrRstN}#`);
    lines.push(`${w.rdRstN}$`);
    lines.push(`${w.wrEn}%`);
    lines.push(`${w.rdEn}&`);
    lines.push(`b${formatBin(w.wrData, dataWidth)} '`);
    lines.push(`b${formatBin(w.rdData, dataWidth)} (`);
    lines.push(`b${formatBin(w.wbin, ptrW)} )`);
    lines.push(`b${formatBin(w.wgray, ptrW)} *`);
    lines.push(`b${formatBin(w.wq2Rptr, ptrW)} +`);
    lines.push(`b${formatBin(w.rbin, ptrW)} ,`);
    lines.push(`b${formatBin(w.rgray, ptrW)} -`);
    lines.push(`b${formatBin(w.rq2Wptr, ptrW)} .`);
    lines.push(`${w.full}/`);
    lines.push(`${w.almostFull}0`);
    lines.push(`${w.wrOverflow}1`);
    lines.push(`${w.empty}2`);
    lines.push(`${w.almostEmpty}3`);
    lines.push(`${w.rdUnderflow}4`);
  }
  return lines.join('\n') + '\n';
}

/** Analytical resource estimate (NOT a Yosys synthesis report) */
export interface ResourceEstimate {
  memBits: number;
  ptrFfs: number;
  syncFfs: number;
  rstSyncFfs: number;
  flagAndCountFfs: number;
  outputRegFfs: number;
  totalFfs: number;
  estimatedLuts: number;
  bramFitNote: string;
}

export function estimateResources(config: FifoConfig): ResourceEstimate {
  const aw = Math.log2(config.fifoDepth);
  const pw = aw + 1;
  const memBits = config.dataWidth * config.fifoDepth;
  const ptrFfs = pw * 4; // wbin, wgray, rbin, rgray
  const syncFfs = pw * 4; // 2 stages x (w2r + r2w)
  const rstSyncFfs = 4; // 2 stages x 2 domains
  const flagAndCountFfs = 6 + pw * 2; // full, af, ovf, empty, ae, udf + wr_count, rd_count
  const outputRegFfs = config.dataWidth; // registered rd_data
  const totalFfs = ptrFfs + syncFfs + rstSyncFfs + flagAndCountFfs + outputRegFfs;
  // Rough order-of-magnitude LUT estimate: Gray conv + add/sub + comparators + LUTRAM muxing
  const memLuts = memBits <= 1024 ? Math.ceil(memBits / 32) : Math.ceil(memBits / 64);
  const estimatedLuts = memLuts + pw * 10 + 14;
  const bramFitNote =
    memBits >= 2048
      ? 'Suitable for 18Kb/36Kb FPGA Block RAM (BRAM) with unreset storage array.'
      : 'Typically maps to distributed LUTRAM on FPGA fabrics (below BRAM threshold).';

  return {
    memBits,
    ptrFfs,
    syncFfs,
    rstSyncFfs,
    flagAndCountFfs,
    outputRegFfs,
    totalFfs,
    estimatedLuts,
    bramFitNote,
  };
}
