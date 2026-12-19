import { useState } from 'react';
import JSZip from 'jszip';
import {
  createFifoState,
  DEFAULT_CONFIG,
  FifoState,
  stepUntilRdPosedge,
  stepUntilWrPosedge,
} from './sim/asyncFifoSim';
import { REPO_FILES } from './data/repoFiles';
import { SimulatorView } from './components/SimulatorView';
import { VerificationView } from './components/VerificationView';
import { ArchitectureView } from './components/ArchitectureView';
import { RepositoryView } from './components/RepositoryView';
import { ReviewView } from './components/ReviewView';

type TabKey = 'simulator' | 'verification' | 'architecture' | 'repository' | 'review';

const NAV_ITEMS: Array<{ key: TabKey; label: string }> = [
  { key: 'simulator', label: 'Simulator' },
  { key: 'verification', label: 'Verification' },
  { key: 'architecture', label: 'Architecture' },
  { key: 'repository', label: 'Repository' },
  { key: 'review', label: 'Review' },
];

function createInitialDemoState(): FifoState {
  let st = createFifoState(DEFAULT_CONFIG);
  const sampleWords = [0x1a, 0x2b, 0x3c, 0x4d];
  for (const word of sampleWords) {
    st = { ...st, wrEn: 1, wrData: word };
    st = stepUntilWrPosedge(st);
  }
  st = { ...st, wrEn: 0 };
  // Allow wgray to propagate through 2-FF synchronizer and perform 1 read
  st = stepUntilRdPosedge(st);
  st = stepUntilRdPosedge(st);
  st = stepUntilRdPosedge(st);
  st = { ...st, rdEn: 1 };
  st = stepUntilRdPosedge(st);
  st = { ...st, rdEn: 0 };
  return st;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('simulator');
  const [simState, setSimState] = useState<FifoState>(() => createInitialDemoState());
  const [zipping, setZipping] = useState(false);

  const handleDownloadZip = async () => {
    if (zipping) return;
    setZipping(true);
    try {
      const zip = new JSZip();
      const root = zip.folder('ASYNCHRONOUS-FIFO');
      if (root) {
        for (const file of REPO_FILES) {
          root.file(file.path, file.content);
        }
        root.folder('waveforms')?.file('.gitkeep', '');
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ASYNCHRONOUS-FIFO.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  };

  const handleLoadWaveform = (captured: FifoState) => {
    setSimState(captured);
    setActiveTab('simulator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Async FIFO Studio
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-slate-900 text-slate-900 font-medium'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={zipping}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {zipping ? 'Packaging…' : 'Download Repo ZIP'}
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav
          className="flex md:hidden items-center gap-4 px-4 border-t border-slate-100 overflow-x-auto"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`py-2.5 text-xs border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-slate-900 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'simulator' && (
          <SimulatorView state={simState} setState={setSimState} />
        )}
        {activeTab === 'verification' && (
          <VerificationView onLoadWaveform={handleLoadWaveform} />
        )}
        {activeTab === 'architecture' && (
          <ArchitectureView config={simState.config} />
        )}
        {activeTab === 'repository' && (
          <RepositoryView onDownloadZip={handleDownloadZip} />
        )}
        {activeTab === 'review' && <ReviewView />}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>ASYNCHRONOUS-FIFO · SystemVerilog-2012 Dual-Clock RTL &amp; CDC Workbench</span>
          <span>MIT License · External EDA tools (Icarus Verilog, Yosys) run locally via exported scripts</span>
        </div>
      </footer>
    </div>
  );
}
