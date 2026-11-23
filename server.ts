import express from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);

const ROOT_DIR = process.cwd();
const NATIVE_DIR = path.resolve(ROOT_DIR, 'native');

interface CodeFileSummary {
  path: string;
  name: string;
  category: 'Build' | 'C++ Headers' | 'C++ Sources' | 'Lua Scripts' | 'Unit Tests' | 'Documentation';
  language: string;
  lineCount: number;
  sizeBytes: number;
}

function classifyFile(relPath: string): { category: CodeFileSummary['category']; language: string } {
  if (relPath.startsWith('include/')) return { category: 'C++ Headers', language: 'cpp' };
  if (relPath.startsWith('src/')) return { category: 'C++ Sources', language: 'cpp' };
  if (relPath.startsWith('scripts/')) return { category: 'Lua Scripts', language: 'lua' };
  if (relPath.startsWith('tests/')) return { category: 'Unit Tests', language: 'cpp' };
  if (relPath.startsWith('docs/')) return { category: 'Documentation', language: 'markdown' };
  return { category: 'Build', language: relPath.endsWith('.txt') ? 'cmake' : 'makefile' };
}

async function collectNativeFiles(dir: string, baseRel = ''): Promise<CodeFileSummary[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results: CodeFileSummary[] = [];

  for (const entry of entries) {
    if (entry.name === 'build' || entry.name.startsWith('.')) continue;
    const absPath = path.join(dir, entry.name);
    const relPath = baseRel ? `${baseRel}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      const nested = await collectNativeFiles(absPath, relPath);
      results.push(...nested);
    } else if (entry.isFile()) {
      const content = await fs.readFile(absPath, 'utf8');
      const { category, language } = classifyFile(relPath);
      results.push({
        path: relPath,
        name: entry.name,
        category,
        language,
        lineCount: content.split('\n').length,
        sizeBytes: Buffer.byteLength(content, 'utf8'),
      });
    }
  }

  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function resolveSafeNativePath(relPath: string): string | null {
  if (!relPath || typeof relPath !== 'string') return null;
  const resolved = path.resolve(NATIVE_DIR, relPath);
  if (!resolved.startsWith(NATIVE_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/codebase', async (_req, res) => {
    try {
      const files = await collectNativeFiles(NATIVE_DIR);
      res.json({ files });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list codebase' });
    }
  });

  app.get('/api/codebase/file', async (req, res) => {
    const relPath = String(req.query.path ?? '');
    const safePath = resolveSafeNativePath(relPath);
    if (!safePath) {
      res.status(400).json({ error: 'Invalid file path' });
      return;
    }
    try {
      const content = await fs.readFile(safePath, 'utf8');
      const { category, language } = classifyFile(relPath);
      res.json({ path: relPath, category, language, content });
    } catch {
      res.status(404).json({ error: 'File not found' });
    }
  });

  app.get('/api/docs', async (_req, res) => {
    const docOrder = [
      'ARCHITECTURE.md',
      'LUA_SCRIPTING_API.md',
      'PROCGEN_AND_COMBAT_MATH.md',
      'BUILD_AND_TESTING.md',
    ];
    try {
      const docs = await Promise.all(
        docOrder.map(async (filename) => {
          const full = path.join(NATIVE_DIR, 'docs', filename);
          const content = await fs.readFile(full, 'utf8');
          const firstLine = content.split('\n')[0]?.replace(/^#\s*/, '').trim() || filename;
          return { id: filename, title: firstLine, content };
        }),
      );
      res.json({ docs });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read docs' });
    }
  });

  app.post('/api/tests/run', async (_req, res) => {
    try {
      const buildExec = await execFileAsync('make', ['-j4', 'build'], {
        cwd: NATIVE_DIR,
        timeout: 60000,
      });

      let stdout = '';
      let stderr = '';
      let exitCode = 0;
      try {
        const testExec = await execFileAsync('./build/kyiv95_tests', ['--json'], {
          cwd: NATIVE_DIR,
          timeout: 15000,
        });
        stdout = testExec.stdout;
        stderr = testExec.stderr;
      } catch (runErr: unknown) {
        const e = runErr as { code?: number; stdout?: string; stderr?: string };
        exitCode = typeof e.code === 'number' ? e.code : 1;
        stdout = e.stdout ?? '';
        stderr = e.stderr ?? '';
      }

      const report = JSON.parse(stdout);
      res.json({
        success: exitCode === 0 && report.failed === 0,
        exitCode,
        compilerOutput: [buildExec.stdout, buildExec.stderr].filter(Boolean).join('\n').trim(),
        stderr: stderr.trim(),
        report,
      });
    } catch (err: unknown) {
      const e = err as { message?: string; stdout?: string; stderr?: string };
      res.status(500).json({
        success: false,
        exitCode: 1,
        compilerOutput: [e.stdout, e.stderr, e.message].filter(Boolean).join('\n'),
        report: null,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('KYIV-95 Workbench running on http://0.0.0.0:3000');
  });
}

startServer();
