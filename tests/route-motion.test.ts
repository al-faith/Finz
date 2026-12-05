import test from 'node:test';
import assert from 'node:assert/strict';

import { slideDirection } from '../src/app/route-motion.ts';

test('tab kanan masuk dari kanan dan tab kiri dari kiri', () => {
  assert.equal(slideDirection('home', 'transactions'), 'from-right');
  assert.equal(slideDirection('transactions', 'sen'), 'from-right');
  assert.equal(slideDirection('sen', 'savings'), 'from-right');
  assert.equal(slideDirection('savings', 'sen'), 'from-left');
  assert.equal(slideDirection('transactions', 'home'), 'from-left');
});

test('pengaturan selalu masuk dari kanan', () => {
  assert.equal(slideDirection('home', 'settings'), 'from-right');
  assert.equal(slideDirection('savings', 'settings'), 'from-right');
  assert.equal(slideDirection('sen', 'settings'), 'from-right');
});

test('rute yang sama tetap punya arah yang stabil', () => {
  assert.equal(slideDirection('home', 'home'), 'from-right');
  assert.equal(slideDirection('settings', 'settings'), 'from-right');
});

test('kembali dari pengaturan mengikuti urutan tab', () => {
  assert.equal(slideDirection('settings', 'home'), 'from-left');
  assert.equal(slideDirection('settings', 'savings'), 'from-left');
});
