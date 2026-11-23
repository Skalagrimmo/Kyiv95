import React, { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';

interface DocEntry {
  id: string;
  title: string;
  content: string;
}

function renderMarkdownBlocks(markdown: string): React.ReactNode[] {
  const lines = markdown.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      nodes.push(
        <pre
          key={`code-${i}`}
          className="my-4 p-4 bg-[#0E1114] border border-white/10 rounded-lg text-xs font-mono-tabular text-amber-100/90 overflow-x-auto leading-5"
        >
          {codeLines.join('\n')}
        </pre>,
      );
      continue;
    }

    // Markdown table
    if (line.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      const rows = tableLines
        .filter((r) => !/^\|\s*[-:]+/.test(r))
        .map((r) =>
          r
            .split('|')
            .slice(1, -1)
            .map((cell) => cell.trim()),
        );
      if (rows.length > 0) {
        const [header, ...body] = rows;
        nodes.push(
          <div key={`tbl-${i}`} className="my-4 overflow-x-auto border border-white/10 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#12161B] border-b border-white/10 text-slate-300">
                  {header.map((h, hi) => (
                    <th key={hi} className="py-2.5 px-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                {body.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-2.5 px-3 font-mono-tabular">
                        {cell.replace(/`/g, '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
      }
      continue;
    }

    if (line.startsWith('# ')) {
      nodes.push(
        <h1 key={`h1-${i}`} className="font-display text-2xl font-bold text-white mb-4">
          {line.slice(2)}
        </h1>,
      );
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      nodes.push(
        <h2
          key={`h2-${i}`}
          className="font-display text-lg font-semibold text-amber-400 mt-7 mb-2.5 pt-4 border-t border-white/10"
        >
          {line.slice(3)}
        </h2>,
      );
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      nodes.push(
        <h3 key={`h3-${i}`} className="font-display text-base font-semibold text-slate-100 mt-5 mb-2">
          {line.slice(4)}
        </h3>,
      );
      i++;
      continue;
    }

    if (line.startsWith('---')) {
      i++;
      continue;
    }

    if (line.startsWith('- ') || /^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].startsWith('- ') || /^\d+\.\s/.test(lines[i]))) {
        items.push(lines[i].replace(/^(-\s|\d+\.\s)/, ''));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="my-2.5 space-y-1.5 list-disc list-inside text-sm text-slate-300 leading-6">
          {items.map((item, idx) => (
            <li key={idx}>{item.replace(/\*\*/g, '').replace(/`/g, '')}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (line.trim() === '') {
      i++;
      continue;
    }

    nodes.push(
      <p key={`p-${i}`} className="text-sm text-slate-300 leading-6 my-2.5 max-w-[75ch]">
        {line.replace(/\$\$/g, '').replace(/\*\*/g, '').replace(/`/g, '')}
      </p>,
    );
    i++;
  }

  return nodes;
}

export const DocsViewer: React.FC = () => {
  const [docs, setDocs] = useState<DocEntry[]>([]);
  const [activeId, setActiveId] = useState<string>('ARCHITECTURE.md');
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    fetch('/api/docs')
      .then((res) => res.json())
      .then((data: { docs: DocEntry[] }) => {
        if (!active) return;
        setDocs(data.docs);
        if (data.docs.length > 0) setActiveId(data.docs[0].id);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentDoc = docs.find((d) => d.id === activeId) ?? null;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-bold text-white tracking-tight">
          Architecture and Modding Documentation
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Engineering manuals for the C++20 modular core, Lua 5.4 scripting contracts, procedural generation invariants, and CMake/Make builds.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 bg-[#161A1F] border border-white/10 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-xs font-medium text-slate-300 flex items-center gap-2">
            <BookOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>Manual Chapters</span>
          </div>
          <div className="divide-y divide-white/5">
            {docs.map((doc, idx) => {
              const active = doc.id === activeId;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setActiveId(doc.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    active ? 'bg-amber-500/15 text-amber-200' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <div className="text-xs font-medium">
                    0{idx + 1}. {doc.title}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">{doc.id}</div>
                </button>
              );
            })}
          </div>
        </aside>

        <article className="lg:col-span-9 bg-[#161A1F] border border-white/10 rounded-lg p-6 sm:p-8">
          {loading ? (
            <div className="text-sm text-slate-400">Loading documentation...</div>
          ) : currentDoc ? (
            <div>{renderMarkdownBlocks(currentDoc.content)}</div>
          ) : (
            <div className="text-sm text-slate-400">Documentation chapter not found.</div>
          )}
        </article>
      </div>
    </div>
  );
};
