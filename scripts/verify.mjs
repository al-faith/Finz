#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELAY_DIR = path.join(ROOT, 'relay');
const ARCHIVE_DIR = path.join(RELAY_DIR, 'archive');
const LOGS_DIR = path.join(RELAY_DIR, 'logs');
const DIST_DIR = path.join(ROOT, 'dist');
const MAX_LOG_BYTES = 200 * 1024;
const STEP_TIMEOUT_MS = 5 * 60 * 1000;

const PNPM = (() => {
  const execPath = process.env.npm_execpath;
  if (execPath) {
    if (/\.(?:c?js|mjs)$/i.test(execPath)) {
      return { command: process.execPath, args: [execPath], shell: false };
    }
    return { command: execPath, args: [], shell: false };
  }
  return {
    command: process.platform === 'win32' ? 'corepack.cmd' : 'corepack',
    args: ['pnpm'],
    shell: process.platform === 'win32',
  };
})();

const STEPS = [
  { id: 'tsc', label: 'tsc --noEmit', args: ['exec', 'tsc', '--noEmit'], kind: 'plain' },
  { id: 'test', label: 'pnpm test', args: ['test'], kind: 'test' },
  { id: 'test-rules', label: 'pnpm test:rules', args: ['test:rules'], kind: 'test' },
  { id: 'test-store', label: 'pnpm test:store', args: ['test:store'], kind: 'test' },
  { id: 'build', label: 'pnpm build', args: ['build'], kind: 'build' },
];

function stripAnsi(value) {
  return value.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function firstLine(value) {
  return stripAnsi(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) ?? 'tanpa keluaran';
}

function firstFailureReason(value) {
  const lines = stripAnsi(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const interesting = lines.find((line) => /(?:error|failed|failure|cannot|not found|tidak|gagal|exception)/i.test(line));
  return (interesting ?? lines[0] ?? 'tanpa keluaran').slice(0, 180);
}

function detectBlockedReason(stepId, value) {
  if (stepId !== 'test-rules' && stepId !== 'test-store') return null;
  if (/(?:java(?:\.exe)?\s*(?:not found|not installed|tidak ditemukan)|java: command not found|could not find (?:a )?java|no java (?:runtime|executable))/i.test(value)) {
    return 'Java tidak ada';
  }
  if (/(?:port \d+ is already in use|address already in use|EADDRINUSE)/i.test(value)) {
    return 'port emulator dipakai';
  }
  return null;
}

function killTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    return;
  }
  try {
    child.kill('SIGKILL');
  } catch {
    // Proses sudah berhenti.
  }
}

function runStep(step) {
  return new Promise((resolve) => {
    let child;
    let timeout;
    let settled = false;
    let timedOut = false;
    let spawnError = null;
    const chunks = [];

    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      resolve({
        step,
        text: Buffer.concat(chunks).toString('utf8'),
        code,
        signal,
        timedOut,
        spawnError,
      });
    };

    try {
      child = spawn(PNPM.command, [...PNPM.args, ...step.args], {
        cwd: ROOT,
        env: {
          ...process.env,
          CI: '1',
          NO_COLOR: '1',
          FORCE_COLOR: '0',
        },
        shell: PNPM.shell,
        windowsHide: true,
      });
    } catch (error) {
      spawnError = error;
      finish(null, null);
      return;
    }

    child.stdout?.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    child.stderr?.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    child.on('error', (error) => {
      spawnError = error;
      finish(null, null);
    });
    child.on('close', (code, signal) => finish(code, signal));

    timeout = setTimeout(() => {
      timedOut = true;
      killTree(child);
      setTimeout(() => finish(null, null), 2000);
    }, STEP_TIMEOUT_MS);
  });
}

function parseSummaryCount(text, key) {
  const clean = stripAnsi(text);
  for (const marker of ['ℹ', '#']) {
    const match = clean.match(new RegExp(`^${escapeRegExp(marker)}\\s*${key}\\s+(\\d+)\\s*$`, 'm'));
    if (match) return Number(match[1]);
  }
  return null;
}

function parseTestLines(text) {
  return stripAnsi(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[✔✖]\s+/.test(line));
}

async function walkFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await walkFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function toRelative(filePath) {
  return path.relative(ROOT, filePath).split(path.sep).join('/');
}

async function collectBuildArtifacts() {
  const result = { assets: [], initialScripts: [], error: null };
  try {
    const files = await walkFiles(path.join(DIST_DIR, 'assets'));
    const assets = await Promise.all(files.map(async (filePath) => {
      const fileStat = await stat(filePath);
      return { file: toRelative(filePath), bytes: fileStat.size };
    }));
    result.assets = assets.sort((left, right) => left.file.localeCompare(right.file));
  } catch (error) {
    result.error = error?.code === 'ENOENT' ? 'dist/assets tidak ada' : firstLine(String(error));
  }

  try {
    const html = await readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
    const sources = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)]
      .map((match) => match[1])
      .filter((source) => /\.js(?:[?#]|$)/i.test(source));
    result.initialScripts = await Promise.all(sources.map(async (source) => {
      const cleanSource = source.split(/[?#]/)[0];
      const filePath = path.join(DIST_DIR, cleanSource.replace(/^\/+/, ''));
      try {
        const fileStat = await stat(filePath);
        return { source, file: toRelative(filePath), bytes: fileStat.size };
      } catch {
        return { source, file: toRelative(filePath), bytes: null };
      }
    }));
  } catch (error) {
    result.error = result.error ?? firstLine(String(error));
  }

  return result;
}

function parseStepResult(result) {
  const clean = stripAnsi(result.text);
  const testLines = result.step.kind === 'test' ? parseTestLines(clean) : [];
  const tests = result.step.kind === 'test' ? {
    total: parseSummaryCount(clean, 'tests'),
    pass: parseSummaryCount(clean, 'pass'),
    fail: parseSummaryCount(clean, 'fail'),
    lines: testLines,
    failed: testLines.filter((line) => line.startsWith('✖') && !/^✖\s+failing tests:?\s*$/i.test(line)),
  } : null;

  let status = 'LULUS';
  let reason = '';
  if (result.spawnError) {
    status = 'TIDAK BERJALAN';
    reason = result.spawnError.code === 'ENOENT'
      ? 'perintah tidak ditemukan (ENOENT)'
      : firstLine(result.spawnError.message);
  } else if (result.timedOut) {
    status = 'GAGAL';
    reason = 'timeout 5 menit';
  } else if (result.code !== 0) {
    const blocked = detectBlockedReason(result.step.id, clean);
    if (blocked) {
      status = 'TIDAK BERJALAN';
      reason = blocked;
    } else {
      status = 'GAGAL';
      if (tests?.fail) {
        reason = `${tests.fail} tes gagal`;
      } else if (result.signal) {
        reason = `dihentikan signal ${result.signal}`;
      } else {
        reason = firstFailureReason(clean);
      }
    }
  }

  return {
    ...result,
    status,
    reason,
    tests,
    logFile: `${result.step.id}.log`,
  };
}

function runGit(args) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trimEnd();
  } catch (error) {
    return `GAGAL: ${firstLine(String(error))}`;
  }
}

function currentBranch() {
  const status = runGit(['status', '--short', '--branch']);
  const first = status.split(/\r?\n/)[0] ?? '';
  const branch = first.replace(/^##\s*/, '').split('...')[0].trim();
  return branch || 'TIDAK DIKETAHUI';
}

function tableCell(value) {
  return String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

function statusCell(result) {
  return result.reason ? `${result.status} - ${result.reason}` : result.status;
}

function renderVerify(resultRows, artifacts, branch, logOutput, statusOutput, logLines) {
  const generatedAt = new Date().toISOString();
  const resultTable = [
    '| Langkah | Kode keluar | Status | Tes | Lulus | Gagal | Tes gagal | Log |',
    '|---|---:|---|---:|---:|---:|---|---|',
    ...resultRows.map((result) => {
      const tests = result.tests;
      const failed = tests?.failed?.length ? tests.failed.join('<br>') : '-';
      return `| ${tableCell(result.step.label)} | ${result.code === null ? '-' : result.code} | ${tableCell(statusCell(result))} | ${tests?.total ?? '-'} | ${tests?.pass ?? '-'} | ${tests?.fail ?? '-'} | ${tableCell(failed)} | relay/logs/${result.logFile} |`;
    }),
  ].join('\n');

  const assetTable = artifacts.assets.length
    ? [
      '| Berkas | Byte |',
      '|---|---:|',
      ...artifacts.assets.map((asset) => `| ${tableCell(asset.file)} | ${asset.bytes} |`),
    ].join('\n')
    : 'Tidak ada berkas di dist/assets.';

  const initialTable = artifacts.initialScripts.length
    ? [
      '| src | Berkas | Byte |',
      '|---|---|---:|',
      ...artifacts.initialScripts.map((script) => `| ${tableCell(script.source)} | ${tableCell(script.file)} | ${script.bytes ?? '-'} |`),
    ].join('\n')
    : 'Tidak ada <script src="*.js"> di dist/index.html.';

  return [
    '# VERIFY',
    '',
    `- Waktu: ${generatedAt}`,
    `- Branch: ${branch}`,
    '',
    '## Git log',
    '',
    '```text',
    logOutput || '(kosong)',
    '```',
    '',
    '## Git status',
    '',
    '```text',
    statusOutput || '(bersih)',
    '```',
    '',
    '## Hasil',
    '',
    resultTable,
    '',
    '## Berkas build',
    '',
    artifacts.error ? `Catatan: ${artifacts.error}` : 'Ukuran diambil dengan fs.stat setelah build.',
    '',
    assetTable,
    '',
    '## JS awal dari dist/index.html',
    '',
    initialTable,
    '',
    '## Log',
    '',
    ...logLines.map((line) => `- ${line}`),
    '',
  ].join('\n');
}

await mkdir(RELAY_DIR, { recursive: true });
await mkdir(ARCHIVE_DIR, { recursive: true });
await mkdir(LOGS_DIR, { recursive: true });

const results = [];
for (const step of STEPS) {
  process.stdout.write(`${step.label} ... `);
  const raw = await runStep(step);
  const parsed = parseStepResult(raw);
  const output = Buffer.from(raw.text, 'utf8');
  const tail = output.length > MAX_LOG_BYTES ? output.subarray(output.length - MAX_LOG_BYTES) : output;
  await writeFile(path.join(LOGS_DIR, parsed.logFile), tail);
  results.push(parsed);
  process.stdout.write(`${parsed.status}${parsed.reason ? ` (${parsed.reason})` : ''}\n`);
}

const testLines = results.flatMap((result) => result.tests?.lines ?? []);
await writeFile(path.join(RELAY_DIR, 'TESTS.txt'), testLines.length ? `${testLines.join('\n')}\n` : '', 'utf8');

const artifacts = await collectBuildArtifacts();
const branch = currentBranch();
const logOutput = runGit(['--no-pager', 'log', '--oneline', '-5']);
const statusOutput = runGit(['status', '--short']);
const logLines = results.map((result) => `relay/logs/${result.logFile}: ${result.status}${result.reason ? ` - ${result.reason}` : ''}`);
const verify = renderVerify(results, artifacts, branch, logOutput, statusOutput, logLines);
await writeFile(path.join(RELAY_DIR, 'VERIFY.md'), verify, 'utf8');

process.exitCode = results.every((result) => result.status === 'LULUS') ? 0 : 1;
