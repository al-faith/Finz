import assert from 'node:assert/strict';
import test from 'node:test';
import { validateTransactionInput, validateWalletInput } from '../src/domain/write-validation.ts';

const wallets = [
  { id: 'w1', name: 'Tunai', kind: 'Tunai' as const, balance: 0 },
  { id: 'w2', name: 'Bank', kind: 'Bank' as const, balance: 0 },
];
const categories = [
  { id: 'c1', name: 'Makan', type: 'expense' as const },
  { id: 'c2', name: 'Gaji', type: 'income' as const },
];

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

test('validateTransactionInput menerima pengeluaran, pemasukan, dan transfer valid', () => {
  assert.equal(validateTransactionInput({
    type: 'expense', amount: 25000, walletId: 'w1', toWalletId: '', categoryId: 'c1', wallets, categories,
  }), null);
  assert.equal(validateTransactionInput({
    type: 'income', amount: 1000000, walletId: 'w2', toWalletId: '', categoryId: 'c2', wallets, categories,
  }), null);
  assert.equal(validateTransactionInput({
    type: 'transfer', amount: 50000, walletId: 'w1', toWalletId: 'w2', categoryId: '', wallets, categories,
  }), null);
});

test('validateTransactionInput menolak nominal nol, pecahan, atau negatif', () => {
  const base = {
    type: 'expense' as const, walletId: 'w1', toWalletId: '', categoryId: 'c1', wallets, categories,
  };
  assert.equal(validateTransactionInput({ ...base, amount: 0 }), 'Nominal harus lebih dari nol.');
  assert.equal(validateTransactionInput({ ...base, amount: -1 }), 'Nominal harus lebih dari nol.');
  assert.equal(validateTransactionInput({ ...base, amount: 10.5 }), 'Nominal harus lebih dari nol.');
});

test('validateTransactionInput menolak dompet kosong dan dompet tidak dikenal', () => {
  const base = {
    type: 'expense' as const, amount: 1000, toWalletId: '', categoryId: 'c1', wallets, categories,
  };
  assert.equal(validateTransactionInput({ ...base, walletId: '' }), 'Pilih dompet dulu.');
  assert.equal(validateTransactionInput({ ...base, walletId: 'w9' }), 'Dompet tidak ditemukan.');
});

test('validateTransactionInput menolak transfer ke dompet yang sama dan kategori salah jenis', () => {
  assert.equal(validateTransactionInput({
    type: 'transfer', amount: 1000, walletId: 'w1', toWalletId: 'w1', categoryId: '', wallets, categories,
  }), 'Dompet asal dan tujuan harus berbeda.');
  assert.equal(validateTransactionInput({
    type: 'expense', amount: 1000, walletId: 'w1', toWalletId: '', categoryId: 'c2', wallets, categories,
  }), 'Kategori tidak sesuai jenis transaksi.');
});
