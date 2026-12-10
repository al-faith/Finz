import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createScrollTrack,
  DOCK_COLLAPSE_DISTANCE,
  DOCK_EXPAND_DISTANCE,
  nextSenDock,
  trackScroll,
} from '../src/app/dock-state.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('trackScroll melipat setelah gulir turun kumulatif >= 32px', () => {
  let track = createScrollTrack(0);
  track = trackScroll(track, 16);
  assert.equal(track.mode, 'expanded');
  track = trackScroll(track, 31);
  assert.equal(track.mode, 'expanded');
  track = trackScroll(track, DOCK_COLLAPSE_DISTANCE);
  assert.equal(track.mode, 'collapsed');
});

test('trackScroll membuka kembali setelah gulir naik >= 12px atau di atas', () => {
  let track = createScrollTrack(0);
  track = trackScroll(track, 120);
  assert.equal(track.mode, 'collapsed');

  track = trackScroll(track, 114);
  assert.equal(track.mode, 'collapsed');

  track = trackScroll(track, 120 - DOCK_EXPAND_DISTANCE);
  assert.equal(track.mode, 'expanded');

  track = trackScroll(track, 200);
  assert.equal(track.mode, 'collapsed');

  track = trackScroll(track, 0);
  assert.equal(track.mode, 'expanded');
});

test('trackScroll tahan terhadap nilai NaN, Infinity, dan negatif', () => {
  let track = createScrollTrack(Number.NaN);
  assert.equal(track.mode, 'expanded');
  assert.equal(track.lastTop, 0);

  track = trackScroll(track, 80);
  assert.equal(track.mode, 'collapsed');

  track = trackScroll(track, -25);
  assert.equal(track.mode, 'expanded');
  assert.equal(track.lastTop, 0);

  track = trackScroll(track, Number.POSITIVE_INFINITY);
  assert.equal(track.mode, 'expanded');
  assert.equal(track.lastTop, 0);
});

test('nextSenDock hanya membuka nav saat tap-nav dan kembali ke chat pada event lain', () => {
  assert.equal(nextSenDock('chat', 'tap-nav'), 'nav');
  assert.equal(nextSenDock('nav', 'tap-chat'), 'chat');
  assert.equal(nextSenDock('nav', 'select-tab'), 'chat');
  assert.equal(nextSenDock('nav', 'keyboard-open'), 'chat');
  assert.equal(nextSenDock('nav', 'escape'), 'chat');
  assert.equal(nextSenDock('chat', 'escape'), 'chat');
});

test('dock.css hanya menganimasikan transform, opacity, dan visibility non-interpolasi', async () => {
  const css = await readFile(path.join(ROOT, 'src', 'design', 'dock.css'), 'utf8');
  const allowed = new Set(['transform', 'opacity', 'visibility']);
  const offenders: string[] = [];

  for (const match of css.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/gi)) {
    for (const segment of match[1].split(',')) {
      const property = segment.trim().split(/\s+/)[0]?.toLowerCase();
      if (property && !allowed.has(property)) offenders.push(property);
    }
  }

  assert.deepEqual([...new Set(offenders)], []);
});

test('animasi masuk dock tidak memakai fill-mode both/forwards yang mengunci transisi gulir', async () => {
  const css = await readFile(path.join(ROOT, 'src', 'design', 'dock.css'), 'utf8');
  const lockedBlocks = [
    ...css.matchAll(/\.fz-(?:dock-from-sen|sen-dock-entering)[^{]*\{[^}]*animation\s*:[^;]*(?:both|forwards)[^;]*;/gi),
  ];
  assert.equal(lockedBlocks.length, 0);
});
