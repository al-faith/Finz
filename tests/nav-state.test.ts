import test from 'node:test';
import assert from 'node:assert/strict';

import {
  NAV_AUTO_COLLAPSE_MS,
  NAV_SCROLL_THRESHOLD,
  nextNavState,
} from '../src/app/nav-state.ts';

test('kapsul melipat saat scroll ke bawah melewati 24px', () => {
  assert.equal(nextNavState('expanded', { screen: 'home', scrollDelta: NAV_SCROLL_THRESHOLD }), 'expanded');
  assert.equal(nextNavState('expanded', { screen: 'home', scrollDelta: NAV_SCROLL_THRESHOLD + 1 }), 'collapsed');
});

test('kapsul membuka saat scroll ke atas atau kembali ke atas', () => {
  assert.equal(nextNavState('collapsed', { screen: 'transactions', scrollDelta: -1 }), 'expanded');
  assert.equal(nextNavState('collapsed', { screen: 'transactions', atTop: true }), 'expanded');
});

test('Sen mulai collapsed dan hanya terbuka lewat ketukan', () => {
  assert.equal(nextNavState('collapsed', { screen: 'sen' }), 'collapsed');
  assert.equal(nextNavState('collapsed', { screen: 'sen', tapped: true }), 'expanded');
});

test('Sen expanded melipat lagi setelah 5 detik', () => {
  assert.equal(nextNavState('expanded', { screen: 'sen', elapsed: NAV_AUTO_COLLAPSE_MS - 1 }), 'expanded');
  assert.equal(nextNavState('expanded', { screen: 'sen', elapsed: NAV_AUTO_COLLAPSE_MS }), 'collapsed');
});

test('Sen melipat setelah memilih tab dan saat keyboard terbuka', () => {
  assert.equal(nextNavState('expanded', { screen: 'sen', tabSelected: true }), 'collapsed');
  assert.equal(nextNavState('expanded', { screen: 'sen', keyboardOpen: true }), 'collapsed');
});
