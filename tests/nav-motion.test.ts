import test from 'node:test';
import assert from 'node:assert/strict';

import { clampNavDx, navIndex } from '../src/app/nav-motion.ts';

test('navIndex memetakan rute ke slot navigasi', () => {
  assert.equal(navIndex('home'), 0);
  assert.equal(navIndex('transactions'), 1);
  assert.equal(navIndex('sen'), 3);
  assert.equal(navIndex('savings'), 4);
});

test('navIndex tidak memberi slot untuk rute tanpa tab', () => {
  assert.equal(navIndex('settings'), null);
});

test('jarak gulung navigasi di-clamp dan tidak pernah NaN', () => {
  assert.equal(clampNavDx(120), 120);
  assert.equal(clampNavDx(-120), -120);
  assert.equal(clampNavDx(Number.NaN), 0);
  assert.equal(clampNavDx(Number.POSITIVE_INFINITY), 0);
  assert.equal(clampNavDx(20_000), 10_000);
  assert.equal(clampNavDx(-20_000), -10_000);
});
