import test from 'node:test';
import assert from 'node:assert/strict';

import { ERROR_SCREEN_COPY, reloadPage } from '../src/app/error-boundary.ts';

test('salinan layar error memakai teks yang diminta', () => {
  assert.equal(ERROR_SCREEN_COPY.title, 'Terjadi masalah saat menampilkan halaman.');
  assert.equal(
    ERROR_SCREEN_COPY.body,
    'Coba muat ulang. Jika masih terjadi, tutup lalu buka lagi aplikasinya.',
  );
  assert.equal(ERROR_SCREEN_COPY.action, 'Muat ulang');
});

test('aksi muat ulang memanggil reload sekali', () => {
  let calls = 0;
  reloadPage(() => {
    calls += 1;
  });
  assert.equal(calls, 1);
});
