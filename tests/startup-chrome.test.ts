import test from 'node:test';
import assert from 'node:assert/strict';

import { CHROME_COLORS, resolveChromeColor } from '../src/app/theme-chrome.ts';
import { DEMO_SNAPSHOT } from '../src/data/demo-data.ts';
import {
  clearCachedSnapshot,
  loadCachedSnapshot,
  saveCachedSnapshot,
  type SnapshotStorage,
} from '../src/data/snapshot-cache.ts';

function memoryStorage(): SnapshotStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
  };
}

test('resolveChromeColor menyamakan status bar dengan tema dan menggelapkannya saat sheet terbuka', () => {
  assert.equal(resolveChromeColor('light', false), CHROME_COLORS.light.normal);
  assert.equal(resolveChromeColor('light', true), CHROME_COLORS.light.dimmed);
  assert.equal(resolveChromeColor('dark', false), CHROME_COLORS.dark.normal);
  assert.equal(resolveChromeColor('dark', true), CHROME_COLORS.dark.dimmed);
});

test('snapshot cache menyimpan, memuat, menolak cache kedaluwarsa, dan membersihkan data saat logout/hapus', () => {
  const storage = memoryStorage();
  const now = Date.parse('2026-12-10T14:00:00Z');

  assert.equal(loadCachedSnapshot(storage, now), null);
  saveCachedSnapshot('uid_1', DEMO_SNAPSHOT, false, storage, now);

  const loaded = loadCachedSnapshot(storage, now + 60_000);
  assert.ok(loaded);
  assert.equal(loaded.uid, 'uid_1');
  assert.equal(loaded.monthTruncated, false);
  assert.equal(loaded.data.wallets.length, DEMO_SNAPSHOT.wallets.length);

  // Expired (> 30 days) returns null
  assert.equal(loadCachedSnapshot(storage, now + 31 * 24 * 60 * 60 * 1000), null);

  clearCachedSnapshot(storage);
  assert.equal(loadCachedSnapshot(storage, now + 60_000), null);
});
