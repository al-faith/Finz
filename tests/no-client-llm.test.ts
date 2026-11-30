import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FORBIDDEN = /generativelanguage|openrouter|openai|GEMINI_API_KEY/i;
const ROOTS = ['src', 'finz'].map((dir) => fileURLToPath(new URL(`../${dir}`, import.meta.url)));

function collect(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collect(full, files);
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
  return files;
}

test('kode client tidak memuat referensi LLM atau API key', () => {
  const files = ROOTS.flatMap((root) => collect(root));
  assert.ok(files.length > 0, 'tidak ada berkas .ts/.tsx yang dipindai');
  for (const file of files) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), FORBIDDEN, file);
  }
});
