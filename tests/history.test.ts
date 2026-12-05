import test from 'node:test';
import assert from 'node:assert/strict';

import { lastMonths, monthLabel, shiftMonth } from '../src/design/dates.ts';
import {
  THRIFT_HEMAT_RATE,
  barScale,
  buildMonthReport,
  compareMonths,
  thriftStatus,
  type HistoryItem,
} from '../src/domain/history.ts';

function item(overrides: Partial<HistoryItem> & Pick<HistoryItem, 'id' | 'type' | 'amount' | 'date'>): HistoryItem {
  return { categoryName: 'Makan', ...overrides };
}

test('shiftMonth, monthLabel, dan lastMonths melewati batas tahun', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-03', 0), '2026-03');
  assert.equal(monthLabel('2026-12'), 'Desember 2026');
  assert.deepEqual(lastMonths('2026-03', 3), ['2026-01', '2026-02', '2026-03']);
  assert.deepEqual(lastMonths('2026-03', 0), []);
});

test('buildMonthReport hanya menghitung tanggal 1 sampai hari terakhir', () => {
  const report = buildMonthReport([
    item({ id: '1', type: 'income', amount: 100, date: '2026-01-01' }),
    item({ id: '2', type: 'expense', amount: 40, date: '2026-01-31' }),
    item({ id: '3', type: 'expense', amount: 10, date: '2026-01-30' }),
    item({ id: '4', type: 'expense', amount: 999, date: '2026-02-01' }),
  ], false, '2026-01', '2026-02-05');

  assert.equal(report.income, 100);
  assert.equal(report.expense, 50);
  assert.equal(report.net, 50);
  assert.equal(report.dailyExpense[29], 10);
  assert.equal(report.dailyExpense[30], 40);
  assert.equal(report.biggestExpense?.id, '2');
  assert.equal(report.complete, true);
});

test('transfer dihitung terpisah dan tidak masuk pemasukan atau pengeluaran', () => {
  const report = buildMonthReport([
    item({ id: '1', type: 'income', amount: 100, date: '2026-01-02' }),
    item({ id: '2', type: 'expense', amount: 20, date: '2026-01-03' }),
    item({ id: '3', type: 'transfer', amount: 500, date: '2026-01-04', categoryName: null }),
  ], false, '2026-01', '2026-02-01');

  assert.equal(report.income, 100);
  assert.equal(report.expense, 20);
  assert.equal(report.transferCount, 1);
  assert.equal(report.transferTotal, 500);
  assert.equal(report.byCategory.length, 1);
});

test('saldo awal dan transaksi terhapus dikecualikan', () => {
  const report = buildMonthReport([
    item({ id: '1', type: 'income', amount: 1000, date: '2026-01-01', categoryId: 'saldo-awal' }),
    item({ id: '2', type: 'income', amount: 500, date: '2026-01-01', isOpeningBalance: true }),
    item({ id: '3', type: 'expense', amount: 300, date: '2026-01-02', deletedAt: '2026-01-03' }),
  ], false, '2026-01', '2026-02-01');

  assert.equal(report.income, 0);
  assert.equal(report.expense, 0);
  assert.equal(report.savingsRate, null);
  assert.equal(report.biggestExpense, null);
});

test('bulan kosong dan truncated tetap aman', () => {
  const report = buildMonthReport([], true, '2026-04', '2026-05-01');

  assert.equal(report.income, 0);
  assert.equal(report.expense, 0);
  assert.equal(report.savingsRate, null);
  assert.deepEqual(report.byCategory, []);
  assert.equal(report.biggestExpense, null);
  assert.equal(report.complete, false);
  assert.equal(report.averageDaily, 0);
  assert.ok(report.dailyExpense.every((value) => value === 0));
  assert.equal(thriftStatus(report), 'belum-cukup-data');
});

test('savingsRate negatif menghasilkan status boros', () => {
  const report = buildMonthReport([
    item({ id: '1', type: 'income', amount: 100, date: '2026-01-02' }),
    item({ id: '2', type: 'expense', amount: 150, date: '2026-01-03' }),
  ], false, '2026-01', '2026-02-01');

  assert.equal(report.savingsRate, -0.5);
  assert.equal(report.net, -50);
  assert.equal(thriftStatus(report), 'boros');
});

test('kategori tanpa nama dikelompokkan sebagai Tanpa kategori', () => {
  const report = buildMonthReport([
    item({ id: '1', type: 'expense', amount: 20, date: '2026-01-02', categoryId: 'tidak-dikenal', categoryName: null }),
    item({ id: '2', type: 'expense', amount: 30, date: '2026-01-03', categoryName: null }),
  ], false, '2026-01', '2026-02-01');

  assert.deepEqual(report.byCategory, [{ name: 'Tanpa kategori', amount: 50, percent: 100 }]);
});

test('limit lima kategori memakai Lainnya untuk sisanya', () => {
  const items = [60, 50, 40, 30, 20, 10].map((amount, index) => item({
    id: String(index),
    type: 'expense',
    amount,
    date: `2026-01-0${index + 1}`,
    categoryName: `Kategori ${index + 1}`,
  }));
  const report = buildMonthReport(items, false, '2026-01', '2026-02-01');

  assert.equal(report.byCategory.length, 6);
  assert.equal(report.byCategory[5].name, 'Lainnya');
  assert.equal(report.byCategory[5].amount, 10);
  assert.equal(report.byCategory[5].percent, 4.8);
});

test('Februari kabisat punya 29 hari dan hari ke-29 terhitung', () => {
  const report = buildMonthReport([
    item({ id: '1', type: 'expense', amount: 29, date: '2024-02-29', categoryName: 'Transportasi' }),
  ], false, '2024-02', '2024-03-01');

  assert.equal(report.dailyExpense.length, 29);
  assert.equal(report.dailyExpense[28], 29);
  assert.equal(report.averageDaily, 1);
});

test('averageDaily bulan berjalan memakai hari yang sudah berjalan', () => {
  const report = buildMonthReport([
    item({ id: '1', type: 'expense', amount: 100, date: '2026-01-10' }),
  ], false, '2026-01', '2026-01-10');

  assert.equal(report.averageDaily, 10);
  assert.equal(report.dailyExpense.length, 31);
});

test('compareMonths mengembalikan persen dan null untuk pembanding nol', () => {
  assert.deepEqual(
    compareMonths({ income: 120, expense: 80 }, { income: 100, expense: 50 }),
    { expense: 60, income: 20 },
  );
  assert.deepEqual(
    compareMonths({ income: 120, expense: 80 }, { income: 0, expense: 0 }),
    { expense: null, income: null },
  );
});

test('thriftStatus memakai ambang bernama', () => {
  assert.equal(THRIFT_HEMAT_RATE, 0.2);
  assert.equal(thriftStatus({ income: 1000, savingsRate: 0.2 }), 'hemat');
  assert.equal(thriftStatus({ income: 1000, savingsRate: 0.199 }), 'seimbang');
  assert.equal(thriftStatus({ income: 1000, savingsRate: 0 }), 'seimbang');
  assert.equal(thriftStatus({ income: 0, savingsRate: null }), 'belum-cukup-data');
});

test('barScale aman untuk semua nol dan nilai tidak valid', () => {
  assert.deepEqual(barScale([0, 0, 0], 100), [0, 0, 0]);
  assert.deepEqual(barScale([10, 5, 0], 100), [100, 50, 0]);
  assert.deepEqual(barScale([Infinity, NaN, -5], 100), [0, 0, 0]);
  assert.deepEqual(barScale([10], 0), [0]);
});
