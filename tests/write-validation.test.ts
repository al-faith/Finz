import assert from 'node:assert/strict';
import test from 'node:test';
import { validateWalletInput } from '../src/domain/write-validation.ts';

test('validateWalletInput menerima dompet valid', () => {
  assert.equal(validateWalletInput({ name: 'Dompet harian', openingBalance: 250000 }), null);
  assert.equal(validateWalletInput({ name: 'Tanpa saldo', openingBalance: 0 }), null);
});

test('validateWalletInput menolak nama kosong dan terlalu panjang', () => {
  assert.equal(validateWalletInput({ name: '   ', openingBalance: 0 }), 'Nama dompet wajib diisi.');
  assert.equal(
    validateWalletInput({ name: 'a'.repeat(81), openingBalance: 0 }),
    'Nama dompet maksimal 80 karakter.',
  );
});

test('validateWalletInput menolak saldo awal negatif atau pecahan', () => {
  assert.equal(
    validateWalletInput({ name: 'Dompet', openingBalance: -1 }),
    'Saldo awal harus bilangan bulat nol atau lebih.',
  );
  assert.equal(
    validateWalletInput({ name: 'Dompet', openingBalance: 10.5 }),
    'Saldo awal harus bilangan bulat nol atau lebih.',
  );
});
