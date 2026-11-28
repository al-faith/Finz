import test from 'node:test';
import assert from 'node:assert/strict';

import type { Budget, Transaction, Wallet } from '../finz/lib/data/models.ts';
import {
  averageDailyExpense,
  elapsedDaysInMonth,
  formatIDR,
  isNonNegativeInteger,
  isPositiveInteger,
  monthBounds,
  projectedMonthlyExpense,
  remainingBudget,
  safeSpendableAmount,
  summarizePeriod,
  totalBalance,
  transactionDeltaForWallet,
  walletBalance,
} from '../finz/lib/data/money.ts';

const walletCash: Wallet = {
  id: 'wallet_cash',
  userId: 'user_a',
  name: 'Tunai',
  type: 'cash',
  openingBalance: 100000,
  currency: 'IDR',
  color: '#000000',
  icon: 'wallet',
  archived: false,
  sortOrder: 0,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const walletBank: Wallet = {
  ...walletCash,
  id: 'wallet_bank',
  name: 'Bank',
  type: 'bank',
  openingBalance: 500000,
  sortOrder: 1,
};

function transaction(overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount' | 'date'>): Transaction {
  return {
    userId: 'user_a',
    walletId: walletCash.id,
    toWalletId: null,
    categoryId: 'cat_food',
    note: null,
    source: 'manual',
    description: 'Transaksi uji',
    payment: 'QRIS',
    legacyId: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

test('saldo dompet menghitung pemasukan, pengeluaran, dan transfer', () => {
  const rows: Transaction[] = [
    transaction({ id: 't1', type: 'income', amount: 200000, date: '2026-11-02' }),
    transaction({ id: 't2', type: 'expense', amount: 50000, date: '2026-11-03' }),
    transaction({ id: 't3', type: 'transfer', amount: 75000, date: '2026-11-04', categoryId: null, toWalletId: walletBank.id }),
    transaction({ id: 't4', type: 'transfer', amount: 25000, date: '2026-11-05', categoryId: null, walletId: walletBank.id, toWalletId: walletCash.id }),
  ];

  assert.equal(walletBalance(walletCash, rows), 100000 + 200000 - 50000 - 75000 + 25000);
  assert.equal(walletBalance(walletBank, rows), 500000 + 75000 - 25000);
  assert.equal(totalBalance([walletCash, walletBank], rows), 750000);
});

test('saldo tersedia mengabaikan transaksi masa depan', () => {
  const rows: Transaction[] = [
    transaction({ id: 't1', type: 'expense', amount: 10000, date: '2026-11-10' }),
    transaction({ id: 't2', type: 'expense', amount: 99000, date: '2026-11-20' }),
  ];

  assert.equal(walletBalance(walletCash, rows, '2026-11-15'), 90000);
  assert.equal(totalBalance([walletCash], rows, '2026-11-15'), 90000);
});

test('transfer tidak dihitung sebagai pemasukan atau pengeluaran', () => {
  const rows: Transaction[] = [
    transaction({ id: 't1', type: 'income', amount: 100000, date: '2026-11-02' }),
    transaction({ id: 't2', type: 'expense', amount: 40000, date: '2026-11-03' }),
    transaction({ id: 't3', type: 'transfer', amount: 30000, date: '2026-11-04', categoryId: null, toWalletId: walletBank.id }),
  ];

  const summary = summarizePeriod(rows, '2026-11-01', '2026-11-30');
  assert.equal(summary.income, 100000);
  assert.equal(summary.expense, 40000);
  assert.equal(summary.transferIn, 30000);
  assert.equal(summary.transferOut, 30000);
  assert.equal(summary.savingsRate, 0.6);
});

test('proyeksi bulanan memakai hari berjalan, bukan total hari', () => {
  const rows: Transaction[] = [
    transaction({ id: 't1', type: 'expense', amount: 100000, date: '2026-11-01' }),
    transaction({ id: 't2', type: 'expense', amount: 100000, date: '2026-11-10' }),
  ];

  assert.equal(elapsedDaysInMonth('2026-11-14'), 14);
  assert.deepEqual(monthBounds('2026-11-14'), { startDate: '2026-11-01', endDate: '2026-11-30' });
  assert.equal(averageDailyExpense(rows, '2026-11-14'), Math.round(200000 / 14));
  assert.equal(projectedMonthlyExpense(rows, '2026-11-14'), Math.round((200000 / 14) * 30));
});

test('sisa anggaran dan dana aman tidak negatif', () => {
  const budget: Budget = {
    id: 'budget_food',
    userId: 'user_a',
    categoryId: 'cat_food',
    monthlyLimit: 300000,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };
  const rows: Transaction[] = [
    transaction({ id: 't1', type: 'expense', amount: 100000, date: '2026-11-03' }),
    transaction({ id: 't2', type: 'expense', amount: 500000, date: '2026-11-04' }),
  ];

  assert.equal(remainingBudget(budget, rows, '2026-11-01', '2026-11-30'), 0);
  assert.equal(safeSpendableAmount(900000, [budget], rows, '2026-11-01', '2026-11-30'), 900000);
});

test('validasi uang dan format rupiah', () => {
  assert.equal(isPositiveInteger(25000), true);
  assert.equal(isPositiveInteger(0), false);
  assert.equal(isPositiveInteger(25.5), false);
  assert.equal(isNonNegativeInteger(0), true);
  assert.equal(isNonNegativeInteger(-1), false);
  assert.match(formatIDR(25000), /25\.000/);
});

test('delta dompet mengabaikan dompet yang tidak terkait', () => {
  const row = transaction({ id: 't1', type: 'expense', amount: 10000, date: '2026-11-02' });
  assert.equal(transactionDeltaForWallet(row, walletCash.id), -10000);
  assert.equal(transactionDeltaForWallet(row, walletBank.id), 0);
});
