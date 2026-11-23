import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileCode2, Search } from 'lucide-react';

interface CodeFileSummary {
  path: string;
  name: string;
  category: 'Build' | 'C++ Headers' | 'C++ Sources' | 'Lua Scripts' | 'Unit Tests' | 'Documentation';
  language: string;
  lineCount: number;
  sizeBytes: number;
}

const CATEGORIES: Array<'All' | CodeFileSummary['category']> = [
  'All',
  'C++ Headers',
  'C++ Sources',
  'Lua Scripts',
  'Unit Tests',
  'Build',
  'Documentation',
];

export const CodeExplorer: React.FC = () => {
  const [files, setFiles] = useState<CodeFileSummary[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [fileLang, setFileLang] = useState<string>('cpp');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CodeFileSummary['category']>('All');
  const [search, setSearch] = useState<string>('');
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [loadingFile, setLoadingFile] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/codebase')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load codebase manifest');
        return res.json();
      })
      .then((data: { files: CodeFileSummary[] }) => {
        if (!active) return;
        setFiles(data.files);
        if (data.files.length > 0) {
          const preferred =
            data.files.find((f) => f.path === 'include/kyiv95/Engine.hpp') ?? data.files[0];
          setSelectedPath(preferred.path);
        }
        setLoadingList(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch files');
        setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setLoadingFile(true);
    fetch(`/api/codebase/file?path=${encodeURIComponent(selectedPath)}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load file contents');
        return res.json();
      })
      .then((data: { content: string; language: string }) => {
        if (!active) return;
        setFileContent(data.content);
        setFileLang(data.language);
        setLoadingFile(false);
      })
      .catch(() => {
        if (!active) return;
        setFileContent('Error reading file from disk.');
        setLoadingFile(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPath]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      const catOk = categoryFilter === 'All' || f.category === categoryFilter;
      const qOk = !q || f.path.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [files, categoryFilter, search]);

  const selectedMeta = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? null,
    [files, selectedPath],
  );

  const handleCopy = async () => {
    if (!fileContent) return;
    await navigator.clipboard.writeText(fileContent);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const lines = useMemo(() => fileContent.split('\n'), [fileContent]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            C++20 and Lua 5.4 Codebase Explorer
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Inspect modular engine headers, implementations, Lua gameplay scripts, and CMake build definitions directly from disk.
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono-tabular">
          {files.length} source files · C++20 / Lua 5.4
        </div>
      </div>

      {/* Filter Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#161A1F] border border-white/10 rounded-lg">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter modules..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#161A1F] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {error ? (
        <div className="p-6 bg-[#161A1F] border border-red-500/30 rounded-lg text-sm text-red-400">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* File Tree List */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-[#161A1F] border border-white/10 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-white/10 text-xs font-medium text-slate-300 flex items-center justify-between">
              <span>Native Modules</span>
              <span className="font-mono-tabular text-slate-400">{filteredFiles.length}</span>
            </div>
            <div className="max-h-[640px] overflow-y-auto divide-y divide-white/5">
              {loadingList ? (
                <div className="p-4 text-xs text-slate-400">Loading native source tree...</div>
              ) : filteredFiles.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">No files match the current filter.</div>
              ) : (
                filteredFiles.map((file) => {
                  const active = file.path === selectedPath;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start justify-between gap-2 ${
                        active ? 'bg-amber-500/15 text-amber-200' : 'hover:bg-white/5 text-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono-tabular font-medium truncate">
                          {file.path}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {file.category} · {file.lineCount} lines
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Code Viewer */}
          <section className="lg:col-span-8 xl:col-span-9 bg-[#161A1F] border border-white/10 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileCode2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-xs font-mono-tabular text-slate-100 truncate">
                  {selectedPath || 'Select a file'}
                </span>
                {selectedMeta && (
                  <span className="text-xs text-slate-400 font-mono-tabular hidden sm:inline">
                    · {selectedMeta.lineCount} lines · {(selectedMeta.sizeBytes / 1024).toFixed(1)} KB ·{' '}
                    {fileLang.toUpperCase()}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!fileContent}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/5 hover:bg-white/10 text-slate-200 rounded transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy File'}</span>
              </button>
            </div>

            <div className="max-h-[640px] overflow-auto bg-[#0E1114] p-4">
              {loadingFile ? (
                <div className="text-xs text-slate-400 font-mono-tabular">Reading source file...</div>
              ) : (
                <table className="w-full border-collapse text-xs font-mono-tabular leading-5">
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr key={idx} className="hover:bg-white/[0.03]">
                        <td className="select-none pr-4 text-right text-slate-600 w-10 align-top">
                          {idx + 1}
                        </td>
                        <td className="text-slate-200 whitespace-pre">{line || ' '}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
