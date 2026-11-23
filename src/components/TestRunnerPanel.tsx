import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Play, Terminal, XCircle } from 'lucide-react';

interface TestCaseResult {
  suite: string;
  name: string;
  passed: boolean;
  durationMs: number;
  message: string;
}

interface TestRunResponse {
  success: boolean;
  exitCode: number;
  compilerOutput: string;
  stderr?: string;
  report: {
    total: number;
    passed: number;
    failed: number;
    cases: TestCaseResult[];
  } | null;
}

interface TestRunnerPanelProps {
  autoRunSignal: number;
}

export const TestRunnerPanel: React.FC<TestRunnerPanelProps> = ({ autoRunSignal }) => {
  const [running, setRunning] = useState<boolean>(false);
  const [result, setResult] = useState<TestRunResponse | null>(null);
  const [showCompilerLog, setShowCompilerLog] = useState<boolean>(false);

  const runTests = useCallback(async () => {
    setRunning(true);
    try {
      const res = await fetch('/api/tests/run', { method: 'POST' });
      const data = (await res.json()) as TestRunResponse;
      setResult(data);
    } catch (err) {
      setResult({
        success: false,
        exitCode: 1,
        compilerOutput: err instanceof Error ? err.message : 'Request failed',
        report: null,
      });
    } finally {
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    void runTests();
  }, [runTests, autoRunSignal]);

  const totalDuration =
    result?.report?.cases.reduce((acc, c) => acc + c.durationMs, 0) ?? 0;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            Native C++20 Unit Test Runner
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Compiles the C++20 engine with <span className="font-mono-tabular text-slate-200">g++ -std=c++20</span> and executes all modular unit tests including live Lua 5.4 script ingestion.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowCompilerLog((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#161A1F] border border-white/10 rounded-lg text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>{showCompilerLog ? 'Hide Build Log' : 'Show Build Log'}</span>
          </button>

          <button
            type="button"
            onClick={() => void runTests()}
            disabled={running}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-black rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Compiling and Running...' : 'Run Native Tests'}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="bg-[#161A1F] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">Build & Suite Status</div>
          <div
            className={`text-lg font-display font-bold mt-1 ${
              running
                ? 'text-amber-400'
                : result?.success
                  ? 'text-emerald-400'
                  : 'text-red-400'
            }`}
          >
            {running ? 'Running' : result?.success ? 'All Passed' : 'Failed'}
          </div>
        </div>
        <div className="bg-[#161A1F] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">Tests Passed</div>
          <div className="text-lg font-mono-tabular font-bold text-white mt-1">
            {result?.report ? `${result.report.passed} / ${result.report.total}` : '—'}
          </div>
        </div>
        <div className="bg-[#161A1F] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">Failed Assertions</div>
          <div className="text-lg font-mono-tabular font-bold text-white mt-1">
            {result?.report ? result.report.failed : '—'}
          </div>
        </div>
        <div className="bg-[#161A1F] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">Execution Time</div>
          <div className="text-lg font-mono-tabular font-bold text-white mt-1">
            {result?.report ? `${totalDuration.toFixed(2)} ms` : '—'}
          </div>
        </div>
      </div>

      {showCompilerLog && result && (
        <div className="mb-5 bg-[#0E1114] border border-white/10 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-300 mb-2">
            Compiler & Make Output (Exit Code {result.exitCode})
          </div>
          <pre className="text-xs font-mono-tabular text-slate-300 whitespace-pre-wrap overflow-x-auto">
            {result.compilerOutput || 'Build up to date (zero compiler warnings or errors).'}
          </pre>
        </div>
      )}

      {/* Test Cases Table */}
      <div className="bg-[#161A1F] border border-white/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400 bg-[#12161B]">
                <th className="py-3 px-4 font-medium">Suite</th>
                <th className="py-3 px-4 font-medium">Test Case</th>
                <th className="py-3 px-4 font-medium">Outcome</th>
                <th className="py-3 px-4 font-medium text-right">Duration</th>
                <th className="py-3 px-4 font-medium">Diagnostic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {!result && running ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-slate-400">
                    Compiling C++20 sources and executing unit test binary...
                  </td>
                </tr>
              ) : !result?.report ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-red-400">
                    Test execution did not produce a report. Check Build Log for details.
                  </td>
                </tr>
              ) : (
                result.report.cases.map((tc, idx) => (
                  <tr key={`${tc.suite}-${tc.name}-${idx}`} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 font-mono-tabular text-amber-300 whitespace-nowrap">
                      {tc.suite}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-100">{tc.name}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          tc.passed ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {tc.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{tc.passed ? 'Passed' : 'Failed'}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-300 text-right whitespace-nowrap">
                      {tc.durationMs.toFixed(3)} ms
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-400">{tc.message}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
