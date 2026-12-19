import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText } from 'lucide-react';
import { REPO_FILES, RepoFile } from '../data/repoFiles';

interface RepositoryViewProps {
  onDownloadZip: () => void;
}

const FOLDER_LABELS: Record<RepoFile['folder'], string> = {
  rtl: 'rtl/',
  testbench: 'testbench/',
  simulation: 'simulation/',
  synthesis: 'synthesis/',
  docs: 'docs/',
  root: 'ASYNCHRONOUS-FIFO/',
};

export const RepositoryView: React.FC<RepositoryViewProps> = ({ onDownloadZip }) => {
  const [selectedPath, setSelectedPath] = useState<string>('rtl/async_fifo.sv');
  const [copied, setCopied] = useState(false);

  const activeFile = REPO_FILES.find((f) => f.path === selectedPath) ?? REPO_FILES[0];
  const folders: RepoFile['folder'][] = ['rtl', 'testbench', 'simulation', 'synthesis', 'docs', 'root'];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() ?? activeFile.path;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
      {/* File Tree */}
      <aside className="bg-white border border-slate-200 rounded-lg p-3 space-y-4">
        <div className="px-2 pt-1 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-900">Repository Files</span>
          <span className="text-[11px] font-mono text-slate-500">{REPO_FILES.length} files</span>
        </div>

        <nav className="space-y-3" aria-label="Repository file tree">
          {folders.map((folder) => {
            const files = REPO_FILES.filter((f) => f.folder === folder);
            return (
              <div key={folder}>
                <div className="px-2 text-[11px] font-mono text-slate-400 mb-1">
                  {FOLDER_LABELS[folder]}
                </div>
                <div className="space-y-0.5">
                  {files.map((file) => {
                    const name = file.path.split('/').pop();
                    const active = file.path === activeFile.path;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setSelectedPath(file.path)}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left text-xs font-mono transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-50 text-blue-800 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {file.language === 'sv' ? (
                          <FileCode2 className="w-3.5 h-3.5 shrink-0 text-blue-600" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate">{name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onDownloadZip}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Full Repo (.zip)
          </button>
        </div>
      </aside>

      {/* Code Viewer */}
      <div className="bg-[#0B0F17] border border-slate-800 rounded-lg overflow-hidden min-w-0">
        <div className="px-4 py-3 border-b border-slate-800 bg-[#0F1522] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-xs font-semibold text-slate-100 truncate">
              ASYNCHRONOUS-FIFO/{activeFile.path}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">{activeFile.description}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownloadSingle}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 border border-slate-700 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save File
            </button>
          </div>
        </div>

        <div className="overflow-auto max-h-[680px] dark-scroll">
          <pre className="p-4 text-[12px] leading-[1.6] font-mono text-slate-200">
            {activeFile.content.split('\n').map((line, i) => (
              <div key={i} className="table-row">
                <span className="table-cell pr-4 text-right select-none text-slate-600 w-10">
                  {i + 1}
                </span>
                <span className="table-cell whitespace-pre">{line}</span>
              </div>
            ))}
          </pre>
        </div>
      </div>
    </div>
  );
};
