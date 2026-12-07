import test from 'node:test';
import assert from 'node:assert/strict';

import { parseMotionPreference, resolveMotion } from '../src/app/motion-preference.ts';

test('resolveMotion mengikuti preferensi perangkat hanya pada mode system', () => {
  assert.equal(resolveMotion('system', true), 'kurang');
  assert.equal(resolveMotion('system', false), 'penuh');
});

test('resolveMotion menghormati pilihan on dan reduce', () => {
  assert.equal(resolveMotion('on', true), 'penuh');
  assert.equal(resolveMotion('on', false), 'penuh');
  assert.equal(resolveMotion('reduce', false), 'kurang');
  assert.equal(resolveMotion('reduce', true), 'kurang');
});

test('parseMotionPreference memakai system untuk nilai kosong atau tidak dikenal', () => {
  assert.equal(parseMotionPreference('system'), 'system');
  assert.equal(parseMotionPreference('on'), 'on');
  assert.equal(parseMotionPreference('reduce'), 'reduce');
  assert.equal(parseMotionPreference(null), 'system');
  assert.equal(parseMotionPreference('nyala'), 'system');
});
