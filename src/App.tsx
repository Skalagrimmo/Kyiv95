import { useState } from 'react';
import { CodeExplorer } from './components/CodeExplorer';
import { DocsViewer } from './components/DocsViewer';
import { RetroSectorViewport } from './components/RetroSectorViewport';
import { TestRunnerPanel } from './components/TestRunnerPanel';

type ActiveTab = 'sector' | 'code' | 'tests' | 'docs';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('sector');
  const [testRunSignal, setTestRunSignal] = useState<number>(0);

  const handleRunTestsCta = () => {
    setActiveTab('tests');
    setTestRunSignal((n) => n + 1);
  };

  return (
    <div className="min-h-screen bg-[#0E1114] text-[#E6E8EB] flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="h-[57px] bg-[#161A1F] border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('sector')}
          className="font-display text-lg font-bold tracking-wider text-white hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          KYIV-95
        </button>

        {/* Zone 2: Four concise single-line navigation links */}
        <nav aria-label="Primary sections" className="flex items-center gap-6 overflow-x-auto">
          {(
            [
              { id: 'sector', label: 'Sector 3D' },
              { id: 'code', label: 'C++ & Lua' },
              { id: 'tests', label: 'Unit Tests' },
              { id: 'docs', label: 'Documentation' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-amber-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleRunTestsCta}
            className="px-4 py-2 text-xs font-semibold bg-amber-500 text-black rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            Run Native Tests
          </button>
        </div>
      </header>

      <main className="flex-1">
        {activeTab === 'sector' && <RetroSectorViewport />}
        {activeTab === 'code' && <CodeExplorer />}
        {activeTab === 'tests' && <TestRunnerPanel autoRunSignal={testRunSignal} />}
        {activeTab === 'docs' && <DocsViewer />}
      </main>
    </div>
  );
}
