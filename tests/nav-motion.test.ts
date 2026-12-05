import test from 'node:test';
import assert from 'node:assert/strict';

import { clampNavDx, pillOffset } from '../src/app/nav-motion.ts';

test('bantalan bergeser tepat satu lebar item per indeks', () => {
  assert.equal(pillOffset(0, 72), 0);
  assert.equal(pillOffset(1, 72), 72);
  assert.equal(pillOffset(4, 72), 288);
});

test('bantalan tidak pernah menghasilkan NaN saat ukuran belum terukur', () => {
  assert.equal(pillOffset(Number.NaN, 72), 0);
  assert.equal(pillOffset(2, Number.NaN), 0);
  assert.equal(pillOffset(2, Number.POSITIVE_INFINITY), 0);
});

test('bantalan membatasi indeks ke lima slot navigasi', () => {
  assert.equal(pillOffset(-3, 50), 0);
  assert.equal(pillOffset(9, 50), 200);
  assert.equal(pillOffset(2.9, 50), 100);
});

test('jarak gulung navigasi di-clamp dan tidak pernah NaN', () => {
  assert.equal(clampNavDx(120), 120);
  assert.equal(clampNavDx(-120), -120);
  assert.equal(clampNavDx(Number.NaN), 0);
  assert.equal(clampNavDx(Number.POSITIVE_INFINITY), 0);
  assert.equal(clampNavDx(20_000), 10_000);
  assert.equal(clampNavDx(-20_000), -10_000);
});
