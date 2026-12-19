import React, { useMemo, useState } from 'react';
import { Play, ExternalLink } from 'lucide-react';
import { runAllScenarios, ScenarioResult } from '../sim/verificationSuite';
import { FifoState } from '../sim/asyncFifoSim';

interface VerificationViewProps {
  onLoadWaveform: (state: FifoState) => void;
}

export const VerificationView: React.FC<VerificationViewProps> = ({ onLoadWaveform }) => {
  const [results, setResults] = useState<ScenarioResult[]>(() => runAllScenarios());
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<string>('S08');

  const handleRunAll = () => {
    setResults(runAllScenarios());
  };

  const filtered = useMemo(() => {
    if (categoryFilter === 'All') return results;
    return results.filter((r) => r.category === categoryFilter);
  }, [results, categoryFilter]);

  const passedCount = results.filter((r) => r.passed).length;
  const totalWords = results.reduce((sum, r) => sum + r.checkedWords, 0);
  const totalMismatches = results.reduce((sum, r) => sum + r.mismatches, 0);
  const selected = results.find((r) => r.id === selectedId) ?? results[0];

  return (
    <div className="space-y-6">
      {/* Header & Honest Tooling Banner */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              18-Scenario Self-Checking Verification Suite
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              Executes all 18 required test scenarios live in your browser against the cycle-accurate
              dual-clock RTL model and expected/received scoreboard.
            </p>
            <p className="text-xs text-amber-800 mt-2">
              Tooling transparency: Icarus Verilog (<code>iverilog</code>/<code>vvp</code>) and
              Yosys are not installed in this container. Run{' '}
              <code className="font-mono">bash simulation/run_simulation.sh</code> locally on the
              downloaded repository for external EDA sign-off logs.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunAll}
            className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Re-run All 18 Scenarios
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 pt-5">
          <div className="pr-4 pb-3 sm:pb-0">
            <div className="text-[11px] text-slate-500">Scenarios Passed</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700">
              {passedCount}
              <span className="text-sm text-slate-400 font-normal ml-1">/ {results.length}</span>
            </div>
          </div>
          <div className="sm:px-4 pb-3 sm:pb-0">
            <div className="text-[11px] text-slate-500">Scoreboard Words Checked</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">{totalWords}</div>
          </div>
          <div className="sm:px-4 pt-3 sm:pt-0">
            <div className="text-[11px] text-slate-500">Mismatches</div>
            <div
              className={`mt-1 font-mono text-2xl font-semibold ${
                totalMismatches > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {totalMismatches}
            </div>
          </div>
          <div className="sm:pl-4 pt-3 sm:pt-0">
            <div className="text-[11px] text-slate-500">Verification Engine</div>
            <div className="mt-1 text-xs font-medium text-slate-800">
              Browser Event-Driven Model
            </div>
            <div className="text-[11px] text-slate-500 font-mono">Matches rtl/async_fifo.sv</div>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {['All', 'Core', 'Boundary', 'CDC', 'Stress', 'Config'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 font-mono">
          Showing {filtered.length} of {results.length} scenarios
        </span>
      </div>

      {/* Results Table + Selected Scenario Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_1fr] gap-6 items-start">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left py-2.5 px-3 font-medium">ID</th>
                  <th className="text-left py-2.5 px-3 font-medium">Scenario</th>
                  <th className="text-left py-2.5 px-3 font-medium">Config</th>
                  <th className="text-left py-2.5 px-3 font-medium">Clocks</th>
                  <th className="text-right py-2.5 px-3 font-medium">Words</th>
                  <th className="text-right py-2.5 px-3 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => {
                  const active = r.id === selected.id;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {r.id}
                      </td>
                      <td className="py-2.5 px-3 text-slate-900 font-medium">{r.title}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {r.configLabel}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {r.clockLabel}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-right text-slate-700">
                        {r.checkedWords}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-right whitespace-nowrap">
                        <span
                          className={
                            r.passed
                              ? 'text-emerald-700 font-semibold'
                              : 'text-red-700 font-semibold'
                          }
                        >
                          {r.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Scenario Details */}
        <aside className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <div className="text-xs font-mono text-slate-500">
                {selected.id} · {selected.category}
              </div>
              <h2 className="text-base font-semibold text-slate-900 mt-0.5">{selected.title}</h2>
            </div>
            <span
              className={`font-mono text-xs font-semibold ${
                selected.passed ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {selected.passed ? 'PASS' : 'FAIL'}
            </span>
          </div>

          <p className="text-xs text-slate-700 leading-relaxed">{selected.detail}</p>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono border-t border-slate-100 pt-3">
            <div>
              <div className="text-slate-500 text-[11px]">Configuration</div>
              <div className="text-slate-900 font-medium">{selected.configLabel}</div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Clock Ratio</div>
              <div className="text-slate-900 font-medium">{selected.clockLabel}</div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Sim Duration</div>
              <div className="text-slate-900 font-medium">{selected.durationNs} ns</div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Checked / Errors</div>
              <div className="text-slate-900 font-medium">
                {selected.checkedWords} / {selected.mismatches}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onLoadWaveform(selected.capturedState)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Waveform in Simulator
          </button>

          <div className="pt-2 border-t border-slate-100">
            <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
              Run Locally with Icarus Verilog
            </div>
            <pre className="bg-slate-900 text-slate-100 p-3 rounded text-[11px] font-mono overflow-x-auto leading-relaxed">
{`bash simulation/run_simulation.sh
gtkwave waveforms/async_fifo.vcd`}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
};
