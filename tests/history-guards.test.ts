import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { barScale, buildMonthReport } from '../src/domain/history.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const HISTORY_CSS = path.join(SRC, 'design', 'history.css');

const FORBIDDEN_PACKAGES = [
  'chart.js',
  'chartjs',
  'recharts',
  'd3',
  'victory',
  'apexcharts',
  'echarts',
  'highcharts',
  'plotly.js',
  'framer-motion',
  'motion',
  'gsap',
  'animejs',
  'react-transition-group',
  'popmotion',
  '@formkit/auto-animate',
  '@react-spring/web',
  '@nivo/core',
  '@visx/shape',
];

const ALLOWED_ANIMATED_PROPERTIES = new Set(['transform', 'opacity']);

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

function isForbiddenSpecifier(specifier: string): boolean {
  return FORBIDDEN_PACKAGES.some((name) => {
    if (specifier === name || specifier.startsWith(`${name}/`)) return true;
    if (name === 'd3' && specifier.startsWith('d3-')) return true;
    if (name === '@nivo/core' && specifier.startsWith('@nivo/')) return true;
    if (name === '@react-spring/web' && specifier.startsWith('@react-spring/')) return true;
    return false;
  });
}

function keyframeBodies(css: string): string[] {
  const bodies: string[] = [];
  const marker = '@keyframes';
  let index = css.indexOf(marker);
  while (index !== -1) {
    const open = css.indexOf('{', index);
    if (open === -1) break;
    let depth = 0;
    let close = open;
    for (let cursor = open; cursor < css.length; cursor += 1) {
      if (css[cursor] === '{') depth += 1;
      if (css[cursor] === '}') {
        depth -= 1;
        if (depth === 0) {
          close = cursor;
          break;
        }
      }
    }
    bodies.push(css.slice(open + 1, close));
    index = css.indexOf(marker, close + 1);
  }
  return bodies;
}

test('data grafik semua nol tidak menghasilkan NaN atau Infinity', () => {
  const empty = buildMonthReport([], false, '2026-02', '2026-02-28');
  const chartHeights = barScale([0, 0, 0, 0, 0, 0], 180);
  const dailyHeights = barScale(empty.dailyExpense, 150);
  const values = [
    empty.income,
    empty.expense,
    empty.net,
    empty.averageDaily,
    empty.transferCount,
    empty.transferTotal,
    ...empty.dailyExpense,
    ...chartHeights,
    ...dailyHeights,
  ];

  for (const value of values) {
    assert.ok(Number.isFinite(value), `nilai grafik tidak terbatas: ${value}`);
  }
  assert.deepEqual(chartHeights, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(dailyHeights, empty.dailyExpense.map(() => 0));
  assert.equal(empty.savingsRate, null);
  assert.equal(empty.byCategory.length, 0);
  assert.equal(empty.biggestExpense, null);
});

test('barScale tetap aman untuk nilai nol, negatif, dan tidak valid', () => {
  const scaled = barScale([0, -4, Number.NaN, Number.POSITIVE_INFINITY, 10], 100);
  assert.deepEqual(scaled, [0, 0, 0, 0, 100]);
  assert.ok(scaled.every((value) => Number.isFinite(value)));
});

test('src dan package.json tidak mengimpor library grafik atau animasi', async () => {
  const specifierPattern = /(?:import\s+(?:[^'"]*?\s+from\s+)?|require\s*\(\s*)['"]([^'"]+)['"]/g;
  const offenders: string[] = [];

  for (const file of await sourceFiles(SRC)) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(specifierPattern)) {
      if (isForbiddenSpecifier(match[1])) {
        offenders.push(`${path.relative(ROOT, file).split(path.sep).join('/')} -> ${match[1]}`);
      }
    }
  }

  const packageJson = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const installed = [
    ...Object.keys(packageJson.dependencies ?? {}),
    ...Object.keys(packageJson.devDependencies ?? {}),
  ];
  for (const name of installed) {
    if (isForbiddenSpecifier(name)) offenders.push(`package.json -> ${name}`);
  }

  assert.deepEqual(offenders, []);
});

test('CSS baru hanya menganimasikan transform dan opacity', async () => {
  const css = await readFile(HISTORY_CSS, 'utf8');
  const animated: string[] = [];

  for (const body of keyframeBodies(css)) {
    for (const match of body.matchAll(/([a-z-]+)\s*:/gi)) {
      const property = match[1].toLowerCase();
      if (!ALLOWED_ANIMATED_PROPERTIES.has(property)) animated.push(property);
    }
  }

  for (const match of css.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/gi)) {
    for (const segment of match[1].split(',')) {
      const property = segment.trim().split(/\s+/)[0]?.toLowerCase();
      if (property && !ALLOWED_ANIMATED_PROPERTIES.has(property)) animated.push(property);
    }
  }

  assert.deepEqual([...new Set(animated)], []);
});
