import {
  assertReset,
  createFifoState,
  FifoConfig,
  FifoState,
  formatHex,
  releaseReset,
  stepUntilRdPosedge,
  stepUntilWrPosedge,
} from './asyncFifoSim';

export interface ScenarioResult {
  id: string;
  title: string;
  category: 'Core' | 'Boundary' | 'CDC' | 'Stress' | 'Config';
  configLabel: string;
  clockLabel: string;
  passed: boolean;
  checkedWords: number;
  mismatches: number;
  durationNs: number;
  detail: string;
  capturedState: FifoState;
}

function applyResetSeq(s: FifoState): FifoState {
  let st = assertReset(s, true, true);
  st.wrEn = 0;
  st.rdEn = 0;
  st = stepUntilWrPosedge(st);
  st = stepUntilRdPosedge(st);
  st = releaseReset(st);
  for (let i = 0; i < 3; i++) st = stepUntilWrPosedge(st);
  for (let i = 0; i < 3; i++) st = stepUntilRdPosedge(st);
  return st;
}

function pushWord(s: FifoState, data: number): FifoState {
  let st = { ...s, wrEn: 1, wrData: data };
  st = stepUntilWrPosedge(st);
  st = { ...st, wrEn: 0 };
  return st;
}

function popWord(s: FifoState): FifoState {
  let st = { ...s, rdEn: 1 };
  st = stepUntilRdPosedge(st);
  st = { ...st, rdEn: 0 };
  return st;
}

function waitRdSync(s: FifoState, cycles = 4): FifoState {
  let st = s;
  for (let i = 0; i < cycles; i++) st = stepUntilRdPosedge(st);
  return st;
}

function waitWrSync(s: FifoState, cycles = 4): FifoState {
  let st = s;
  for (let i = 0; i < cycles; i++) st = stepUntilWrPosedge(st);
  return st;
}

function drainAll(s: FifoState, maxSteps = 200): FifoState {
  let st = s;
  let steps = 0;
  while ((st.refQueue.length > 0 || st.empty === 0) && steps < maxSteps) {
    if (st.empty === 0) {
      st = popWord(st);
    } else {
      st = stepUntilRdPosedge(st);
    }
    steps++;
  }
  return st;
}

function makeCfg(
  dataWidth: FifoConfig['dataWidth'],
  fifoDepth: FifoConfig['fifoDepth'],
  wrPeriodNs: number,
  rdPeriodNs: number,
  rdPhaseOffsetNs = 2.5
): FifoConfig {
  return {
    dataWidth,
    fifoDepth,
    almostFullMargin: Math.min(2, fifoDepth - 1),
    almostEmptyMargin: Math.min(2, fifoDepth - 1),
    wrPeriodNs,
    rdPeriodNs,
    rdPhaseOffsetNs,
  };
}

function runScenario(id: string): ScenarioResult {
  switch (id) {
    case 'S01': {
      const cfg = makeCfg(8, 16, 10, 17);
      let st = applyResetSeq(createFifoState(cfg));
      const ok =
        st.empty === 1 &&
        st.full === 0 &&
        st.almostEmpty === 1 &&
        st.almostFull === 0 &&
        st.wrCount === 0 &&
        st.rdCount === 0 &&
        st.wgray === 0 &&
        st.rgray === 0;
      return {
        id,
        title: 'Reset initialization',
        category: 'Core',
        configLabel: '8b × 16',
        clockLabel: '100 / 58.8 MHz',
        passed: ok,
        checkedWords: 0,
        mismatches: ok ? 0 : 1,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'Both domains initialized to empty=1, full=0, pointers=0, occupancy=0 after 2-FF reset release.'
          : 'Unexpected flag or pointer state after reset release.',
        capturedState: st,
      };
    }

    case 'S02': {
      const cfg = makeCfg(8, 16, 10, 15);
      let st = applyResetSeq(createFifoState(cfg));
      st = pushWord(st, 0xa5);
      const stillEmptyRightAfter = st.empty === 1;
      st = waitRdSync(st, 4);
      const ok = stillEmptyRightAfter && st.empty === 0 && st.totalWrites === 1;
      return {
        id,
        title: 'Write a single data word',
        category: 'Core',
        configLabel: '8b × 16',
        clockLabel: '100 / 66.7 MHz',
        passed: ok,
        checkedWords: 0,
        mismatches: ok ? 0 : 1,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'Word 0xA5 stored at mem[0]; empty remained high until wgray crossed 2-FF synchronizer.'
          : 'Single-word write failed to propagate cleanly across CDC.',
        capturedState: st,
      };
    }

    case 'S03': {
      const cfg = makeCfg(8, 16, 10, 15);
      let st = applyResetSeq(createFifoState(cfg));
      st = pushWord(st, 0x5c);
      st = waitRdSync(st, 4);
      st = popWord(st);
      const ok = st.rdData === 0x5c && st.empty === 1 && st.sbPass === 1 && st.sbFail === 0;
      return {
        id,
        title: 'Read a single data word',
        category: 'Core',
        configLabel: '8b × 16',
        clockLabel: '100 / 66.7 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? `Registered rd_data=${formatHex(st.rdData, 8)} matched 0x5C and empty re-asserted.`
          : `Expected 0x5C and empty=1, got ${formatHex(st.rdData, 8)}, empty=${st.empty}.`,
        capturedState: st,
      };
    }

    case 'S04': {
      const cfg = makeCfg(8, 16, 10, 16);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < 6; i++) st = pushWord(st, 0x10 + i);
      st = waitRdSync(st, 4);
      const ok = st.totalWrites === 6 && st.wbin === 6 && st.empty === 0 && st.wrCount === 6;
      return {
        id,
        title: 'Write multiple data words',
        category: 'Core',
        configLabel: '8b × 16',
        clockLabel: '100 / 62.5 MHz',
        passed: ok,
        checkedWords: 0,
        mismatches: ok ? 0 : 1,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'Burst of 6 words accepted sequentially; wbin=6, wr_count=6, empty cleared.'
          : `Write burst mismatch: writes=${st.totalWrites}, wbin=${st.wbin}, wrCount=${st.wrCount}.`,
        capturedState: st,
      };
    }

    case 'S05': {
      const cfg = makeCfg(8, 16, 10, 14);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < 6; i++) st = pushWord(st, 0x20 + i);
      st = waitRdSync(st, 4);
      for (let i = 0; i < 6; i++) st = popWord(st);
      const ok = st.sbPass === 6 && st.sbFail === 0 && st.refQueue.length === 0 && st.empty === 1;
      return {
        id,
        title: 'Read multiple data words',
        category: 'Core',
        configLabel: '8b × 16',
        clockLabel: '100 / 71.4 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'All 6 words read back in strict FIFO order (0x20..0x25) with 0 mismatches.'
          : `Readback mismatch: pass=${st.sbPass}, fail=${st.sbFail}.`,
        capturedState: st,
      };
    }

    case 'S06': {
      const cfg = makeCfg(8, 8, 10, 19);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < cfg.fifoDepth; i++) st = pushWord(st, 0xc0 + i);
      const ok = st.totalWrites === cfg.fifoDepth && st.wbin === cfg.fifoDepth;
      return {
        id,
        title: 'Fill FIFO completely',
        category: 'Boundary',
        configLabel: '8b × 8',
        clockLabel: '100 / 52.6 MHz',
        passed: ok,
        checkedWords: 0,
        mismatches: ok ? 0 : 1,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? `Wrote all ${cfg.fifoDepth} entries; wbin wrapped MSB to ${cfg.fifoDepth} (wgray=0b${st.wgray.toString(2).padStart(4, '0')}).`
          : `Expected ${cfg.fifoDepth} writes, recorded ${st.totalWrites}.`,
        capturedState: st,
      };
    }

    case 'S07': {
      const cfg = makeCfg(8, 8, 10, 19);
      let st = applyResetSeq(createFifoState(cfg));
      let sawAlmostFull = false;
      for (let i = 0; i < cfg.fifoDepth; i++) {
        st = pushWord(st, 0xd0 + i);
        if (st.almostFull === 1) sawAlmostFull = true;
      }
      const ok = sawAlmostFull && st.full === 1 && st.wrCount === cfg.fifoDepth;
      return {
        id,
        title: 'Verify full & almost_full flags',
        category: 'Boundary',
        configLabel: '8b × 8',
        clockLabel: '100 / 52.6 MHz',
        passed: ok,
        checkedWords: 0,
        mismatches: ok ? 0 : 1,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'almost_full asserted at margin threshold and full asserted at occupancy=8 via 2-MSB inverted Gray match.'
          : `Flag failure: almostFullSeen=${sawAlmostFull}, full=${st.full}, wrCount=${st.wrCount}.`,
        capturedState: st,
      };
    }

    case 'S08': {
      const cfg = makeCfg(8, 8, 10, 19);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < cfg.fifoDepth; i++) st = pushWord(st, 0x30 + i);
      const wbinBefore = st.wbin;
      st = pushWord(st, 0xff); // Should be blocked!
      const ovfPulsed = st.wrOverflow === 1 && st.overflowCount === 1;
      const ptrHeld = st.wbin === wbinBefore && st.totalWrites === cfg.fifoDepth;
      st = drainAll(st);
      const ok = ovfPulsed && ptrHeld && st.sbPass === cfg.fifoDepth && st.sbFail === 0;
      return {
        id,
        title: 'Attempt write while full',
        category: 'Boundary',
        configLabel: '8b × 8',
        clockLabel: '100 / 52.6 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'Overflow write 0xFF blocked, wr_overflow pulsed, wbin held constant, stored data uncorrupted.'
          : 'Overflow protection check failed.',
        capturedState: st,
      };
    }

    case 'S09': {
      const cfg = makeCfg(8, 8, 10, 13);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < 8; i++) st = pushWord(st, 0x40 + i);
      st = waitRdSync(st, 4);
      for (let i = 0; i < 8; i++) st = popWord(st);
      const ok = st.totalReads === 8 && st.sbPass === 8 && st.sbFail === 0;
      return {
        id,
        title: 'Empty FIFO completely',
        category: 'Boundary',
        configLabel: '8b × 8',
        clockLabel: '100 / 76.9 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'Drained all 8 words in exact order; scoreboard verified 8/8 matches.'
          : `Drain error: reads=${st.totalReads}, pass=${st.sbPass}, fail=${st.sbFail}.`,
        capturedState: st,
      };
    }

    case 'S10': {
      const cfg = makeCfg(8, 8, 10, 13);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < 8; i++) st = pushWord(st, 0x70 + i);
      st = waitRdSync(st, 4);
      let sawAlmostEmpty = false;
      for (let i = 0; i < 8; i++) {
        st = popWord(st);
        if (st.almostEmpty === 1) sawAlmostEmpty = true;
      }
      const ok = sawAlmostEmpty && st.empty === 1 && st.rdCount === 0;
      return {
        id,
        title: 'Verify empty & almost_empty flags',
        category: 'Boundary',
        configLabel: '8b × 8',
        clockLabel: '100 / 76.9 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'almost_empty asserted before final drain and empty asserted immediately when rgray_next == rq2_wptr.'
          : `Empty flag error: ae=${sawAlmostEmpty}, empty=${st.empty}, rdCount=${st.rdCount}.`,
        capturedState: st,
      };
    }

    case 'S11': {
      const cfg = makeCfg(8, 8, 10, 13);
      let st = applyResetSeq(createFifoState(cfg));
      const rbinBefore = st.rbin;
      st = popWord(st);
      const ok = st.rdUnderflow === 1 && st.underflowCount === 1 && st.rbin === rbinBefore && st.totalReads === 0;
      return {
        id,
        title: 'Attempt read while empty',
        category: 'Boundary',
        configLabel: '8b × 8',
        clockLabel: '100 / 76.9 MHz',
        passed: ok,
        checkedWords: 0,
        mismatches: ok ? 0 : 1,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'Underflow read blocked, rd_underflow pulsed, rbin held at 0, no spurious scoreboard pop.'
          : 'Underflow protection check failed.',
        capturedState: st,
      };
    }

    case 'S12': {
      const cfg = makeCfg(8, 8, 10, 10, 5);
      let st = applyResetSeq(createFifoState(cfg));
      // Preload half-full so both sides operate concurrently
      for (let i = 0; i < 4; i++) st = pushWord(st, 0x90 + i);
      st = waitRdSync(st, 3);
      for (let i = 0; i < 12; i++) {
        st.wrEn = st.full === 0 ? 1 : 0;
        st.wrData = (0xa0 + i) & 0xff;
        st.rdEn = st.empty === 0 ? 1 : 0;
        st = stepUntilWrPosedge(st);
      }
      st.wrEn = 0;
      st.rdEn = 0;
      st = drainAll(st);
      const ok = st.sbFail === 0 && st.refQueue.length === 0 && st.sbPass >= 12;
      return {
        id,
        title: 'Simultaneous read & write',
        category: 'CDC',
        configLabel: '8b × 8',
        clockLabel: '100 / 100 MHz (180° offset)',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? `Concurrent wr_en & rd_en across 180° shifted clocks: ${st.sbPass} words verified, 0 errors.`
          : `Simultaneous R/W failed: pass=${st.sbPass}, fail=${st.sbFail}.`,
        capturedState: st,
      };
    }

    case 'S13': {
      // Fast write / slow read AND slow write / fast read
      const cfgA = makeCfg(8, 16, 8, 27.4, 3.1); // 125 MHz / 36.5 MHz
      let stA = applyResetSeq(createFifoState(cfgA));
      for (let i = 0; i < 40; i++) {
        stA.wrEn = stA.full === 0 ? 1 : 0;
        stA.wrData = (i * 7 + 3) & 0xff;
        stA.rdEn = stA.empty === 0 ? 1 : 0;
        stA = stepUntilWrPosedge(stA);
      }
      stA.wrEn = 0;
      stA.rdEn = 0;
      stA = drainAll(stA, 400);

      const cfgB = makeCfg(8, 16, 22.6, 7, 1.3); // 44.2 MHz / 142.8 MHz
      let stB = applyResetSeq(createFifoState(cfgB));
      for (let i = 0; i < 30; i++) {
        stB.wrEn = stB.full === 0 ? 1 : 0;
        stB.wrData = (0x55 ^ i) & 0xff;
        stB.rdEn = stB.empty === 0 ? 1 : 0;
        stB = stepUntilRdPosedge(stB);
      }
      stB.wrEn = 0;
      stB.rdEn = 0;
      stB = drainAll(stB, 400);

      const ok = stA.sbFail === 0 && stB.sbFail === 0 && stA.refQueue.length === 0 && stB.refQueue.length === 0;
      return {
        id,
        title: 'Unrelated wr_clk / rd_clk ratios',
        category: 'CDC',
        configLabel: '8b × 16',
        clockLabel: '125/36.5 & 44.2/142.8 MHz',
        passed: ok,
        checkedWords: stA.sbPass + stB.sbPass,
        mismatches: stA.sbFail + stB.sbFail,
        durationNs: Number((stA.timeNs + stB.timeNs).toFixed(1)),
        detail: ok
          ? `Both fast-wr/slow-rd (${stA.sbPass} words) and slow-wr/fast-rd (${stB.sbPass} words) passed cleanly.`
          : `Clock ratio sweep failed.`,
        capturedState: stA,
      };
    }

    case 'S14': {
      // Deterministic LFSR pseudo-random traffic for reproducible verification
      const cfg = makeCfg(8, 16, 10, 14.6, 4.2);
      let st = applyResetSeq(createFifoState(cfg));
      let lfsr = 0xace1;
      for (let i = 0; i < 120; i++) {
        const bit = ((lfsr >> 0) ^ (lfsr >> 2) ^ (lfsr >> 3) ^ (lfsr >> 5)) & 1;
        lfsr = (lfsr >> 1) | (bit << 15);
        st.wrEn = (lfsr & 3) !== 0 && st.full === 0 ? 1 : 0;
        st.wrData = lfsr & 0xff;
        st.rdEn = ((lfsr >> 2) & 3) !== 0 && st.empty === 0 ? 1 : 0;
        st = stepUntilWrPosedge(st);
      }
      st.wrEn = 0;
      st.rdEn = 0;
      st = drainAll(st, 500);
      const ok = st.sbFail === 0 && st.refQueue.length === 0 && st.sbPass > 20;
      return {
        id,
        title: 'Randomized write and read traffic',
        category: 'Stress',
        configLabel: '8b × 16',
        clockLabel: '100 / 68.5 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? `120-cycle LFSR-driven randomized traffic: ${st.sbPass} words verified end-to-end.`
          : `Randomized test failed: pass=${st.sbPass}, fail=${st.sbFail}.`,
        capturedState: st,
      };
    }

    case 'S15': {
      const cfg = makeCfg(8, 8, 9, 11.7, 1.5);
      let st = applyResetSeq(createFifoState(cfg));
      // 3 consecutive wrap-around bursts
      for (let burst = 0; burst < 3; burst++) {
        for (let i = 0; i < 8; i++) st = pushWord(st, (burst * 0x10 + i) & 0xff);
        st = drainAll(st, 200);
      }
      const ok = st.sbPass === 24 && st.sbFail === 0 && st.refQueue.length === 0;
      return {
        id,
        title: 'Back-to-back wrap-around bursts',
        category: 'Stress',
        configLabel: '8b × 8',
        clockLabel: '111 / 85.5 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? '3 full back-to-back wrap-around cycles (24 words) matched across pointer rollovers.'
          : `Wrap-around burst failed: pass=${st.sbPass}, fail=${st.sbFail}.`,
        capturedState: st,
      };
    }

    case 'S16': {
      const cfg = makeCfg(8, 16, 10, 17);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < 5; i++) st = pushWord(st, 0xe0 + i);
      // Mid-operation async reset
      st = applyResetSeq(st);
      const resetClean = st.empty === 1 && st.full === 0 && st.wbin === 0 && st.rbin === 0 && st.wrCount === 0;
      // Post-reset normal traffic
      st = pushWord(st, 0x42);
      st = waitRdSync(st, 4);
      st = popWord(st);
      const ok = resetClean && st.rdData === 0x42 && st.sbFail === 0 && st.empty === 1;
      return {
        id,
        title: 'Reset during active operation',
        category: 'CDC',
        configLabel: '8b × 16',
        clockLabel: '100 / 58.8 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? 'Async reset cleared 5 in-flight words cleanly; post-reset transfer 0x42 verified.'
          : 'Mid-flight reset recovery failed.',
        capturedState: st,
      };
    }

    case 'S17': {
      const cfg = makeCfg(16, 32, 8, 13.3, 2.2);
      let st = applyResetSeq(createFifoState(cfg));
      for (let i = 0; i < 64; i++) {
        st.wrEn = st.full === 0 ? 1 : 0;
        st.wrData = (0x1000 + i * 0x0111) & 0xffff;
        st.rdEn = st.empty === 0 ? 1 : 0;
        st = stepUntilWrPosedge(st);
      }
      st.wrEn = 0;
      st.rdEn = 0;
      st = waitWrSync(st, 2);
      st = drainAll(st, 600);
      const ok = st.sbFail === 0 && st.refQueue.length === 0 && st.sbPass > 20;
      return {
        id,
        title: 'End-to-end data integrity verification',
        category: 'Stress',
        configLabel: '16b × 32',
        clockLabel: '125 / 75.2 MHz',
        passed: ok,
        checkedWords: st.sbPass,
        mismatches: st.sbFail,
        durationNs: Number(st.timeNs.toFixed(1)),
        detail: ok
          ? `16-bit streaming scoreboard checked ${st.sbPass} words with zero bit flips or ordering errors.`
          : `Integrity mismatch: pass=${st.sbPass}, fail=${st.sbFail}.`,
        capturedState: st,
      };
    }

    default: {
      // S18: Multi-configuration parameter sweep (4x4, 16x8, 32x32, 8x64)
      const configs: Array<[FifoConfig['dataWidth'], FifoConfig['fifoDepth'], number]> = [
        [4, 4, 0x0d],
        [16, 8, 0xbeef],
        [32, 32, 0xcafebabe],
        [8, 64, 0x99],
      ];
      let totalWords = 0;
      let totalFails = 0;
      let lastSt = createFifoState(makeCfg(16, 8, 10, 15));
      for (const [dw, fd, pattern] of configs) {
        let st = applyResetSeq(createFifoState(makeCfg(dw, fd, 10, 15)));
        st = pushWord(st, pattern);
        st = waitRdSync(st, 4);
        st = popWord(st);
        totalWords += st.sbPass;
        totalFails += st.sbFail;
        if (dw === 16 && fd === 8) lastSt = st;
      }
      const ok = totalWords === 4 && totalFails === 0;
      return {
        id: 'S18',
        title: 'Multiple FIFO configurations',
        category: 'Config',
        configLabel: '4×4, 16×8, 32×32, 8×64',
        clockLabel: '100 / 66.7 MHz',
        passed: ok,
        checkedWords: totalWords,
        mismatches: totalFails,
        durationNs: Number(lastSt.timeNs.toFixed(1)),
        detail: ok
          ? 'All 4 parameterized geometries (4×4, 16×8, 32×32, 8×64) passed single-word CDC loopback.'
          : 'One or more parameterized geometries failed.',
        capturedState: lastSt,
      };
    }
  }
}

export const SCENARIO_IDS = [
  'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09',
  'S10', 'S11', 'S12', 'S13', 'S14', 'S15', 'S16', 'S17', 'S18',
];

export function runAllScenarios(): ScenarioResult[] {
  return SCENARIO_IDS.map((id) => runScenario(id));
}
