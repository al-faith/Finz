import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(fullPath));
    else if (/\.(?:ts|tsx)$/.test(entry.name)) files.push(fullPath);
  }
  return files;
}

test('src tidak memakai select atau input date bawaan browser', async () => {
  const offenders: string[] = [];
  for (const file of await sourceFiles(SRC)) {
    const source = await readFile(file, 'utf8');
    if (/<select\b/i.test(source) || /type\s*=\s*["']date["']/i.test(source)) {
      offenders.push(path.relative(ROOT, file).split(path.sep).join('/'));
    }
  }
  assert.deepEqual(offenders, []);
});
