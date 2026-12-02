import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  firebaseEmulatorHost,
  hasFirebaseConfig,
  readFirebaseConfig,
  useEmulator,
} from '../src/config/env.ts';
import { localDateString, monthKey } from '../src/design/dates.ts';

const COMPLETE_ENV = {
  VITE_FIREBASE_API_KEY: 'api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'finz.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'finz-project',
  VITE_FIREBASE_APP_ID: 'app-id',
};

function atLocalTime(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  return new Date(year, month - 1, day, hour, minute, 0);
}

test('tanggal lokal memakai komponen waktu setempat, bukan UTC', () => {
  assert.equal(localDateString(atLocalTime(2026, 12, 2, 0, 30)), '2026-12-02');
  assert.equal(localDateString(atLocalTime(2026, 2, 28, 23, 59)), '2026-02-28');
  assert.equal(localDateString(atLocalTime(2027, 1, 1, 0, 0)), '2027-01-01');
  assert.equal(monthKey(atLocalTime(2026, 12, 31, 23, 59)), '2026-12');
  assert.equal(monthKey('2026-12-02'), '2026-12');
});

test('kode src tidak memotong ISO UTC untuk tanggal saja', () => {
  const root = fileURLToPath(new URL('../src', import.meta.url));
  const forbidden = /toISOString\(\)\s*\.slice\(0,\s*10\)|toISOString\(\)\s*\.split\(\s*['"]T['"]\s*\)\[0\]/;
  const files: string[] = [];
  const collect = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) collect(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  };
  collect(root);

  assert.ok(files.length > 0, 'tidak ada berkas .ts/.tsx yang dipindai');
  for (const file of files) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), forbidden, file);
  }
});

test('konfigurasi Firebase wajib lengkap dan tidak kosong', () => {
  assert.equal(hasFirebaseConfig({}), false);
  assert.equal(readFirebaseConfig({}), null);
  assert.equal(hasFirebaseConfig({ ...COMPLETE_ENV, VITE_FIREBASE_API_KEY: '   ' }), false);
  assert.equal(hasFirebaseConfig({ ...COMPLETE_ENV, VITE_FIREBASE_APP_ID: '' }), false);

  assert.deepEqual(readFirebaseConfig(COMPLETE_ENV), {
    apiKey: 'api-key',
    authDomain: 'finz.firebaseapp.com',
    projectId: 'finz-project',
    appId: 'app-id',
  });
});

test('konfigurasi opsional dan emulator hanya aktif bila ditulis true', () => {
  assert.deepEqual(
    readFirebaseConfig({
      ...COMPLETE_ENV,
      VITE_FIREBASE_STORAGE_BUCKET: ' finz.appspot.com ',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
    }),
    {
      apiKey: 'api-key',
      authDomain: 'finz.firebaseapp.com',
      projectId: 'finz-project',
      storageBucket: 'finz.appspot.com',
      messagingSenderId: '123',
      appId: 'app-id',
    },
  );

  assert.equal(useEmulator({}), false);
  assert.equal(useEmulator({ VITE_USE_FIREBASE_EMULATOR: 'false' }), false);
  assert.equal(useEmulator({ VITE_USE_FIREBASE_EMULATOR: 'true' }), true);
  assert.equal(firebaseEmulatorHost({}), '127.0.0.1');
  assert.equal(firebaseEmulatorHost({ VITE_FIREBASE_EMULATOR_HOST: '10.0.0.2' }), '10.0.0.2');
});
