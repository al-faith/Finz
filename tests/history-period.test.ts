import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_CUSTOM_DAYS,
  bucketize,
  buildPeriodReport,
  monthsInRange,
  resolvePeriod,
  type HistoryItem,
} from '../src/domain/history.ts';

function item(overrides: Partial<HistoryItem> & Pick<HistoryItem, 'id' | 'type' | 'amount' | 'date'>): HistoryItem {
  return { categoryName: 'Makan', ...overrides };
}

function finite(values: number[]): boolean {
  return values.every((value) => Number.isFinite(value));
}

test('resolvePeriod bulan memakai batas inklusif dan bulan berjalan berhenti hari ini', () => {
  const current = resolvePeriod('bulan', { month: '2026-11' }, '2026-11-29');
  assert.equal(current.from, '2026-11-01');
  assert.equal(current.to, '2026-11-29');
  assert.equal(current.label, 'November 2026');
  assert.equal(current.granularity, 'hari');

  const past = resolvePeriod('bulan', { month: '2026-10' }, '2026-11-29');
  assert.equal(past.from, '2026-10-01');
  assert.equal(past.to, '2026-10-31');

  const future = resolvePeriod('bulan', { month: '2027-01' }, '2026-11-29');
  assert.equal(future.from, '2026-11-01');
  assert.equal(future.to, '2026-11-29');
});

test('resolvePeriod 7 hari dan 30 hari berakhir hari ini', () => {
  assert.deepEqual(
    resolvePeriod('7-hari', {}, '2026-01-03'),
    { mode: '7-hari', from: '2025-12-28', to: '2026-01-03', label: '7 hari terakhir', granularity: 'hari' },
  );
  const thirty = resolvePeriod('30-hari', {}, '2026-03-01');
  assert.equal(thirty.from, '2026-01-31');
  assert.equal(thirty.to, '2026-03-01');
  assert.equal(thirty.granularity, 'hari');
});

test('resolvePeriod tahun dan kustom menghormati batas', () => {
  const year = resolvePeriod('tahun', { year: 2025 }, '2026-11-29');
  assert.equal(year.from, '2025-01-01');
  assert.equal(year.to, '2025-12-31');
  assert.equal(year.granularity, 'bulan');

  const oneDay = resolvePeriod('kustom', { from: '2026-11-29', to: '2026-11-29' }, '2026-11-29');
  assert.equal(oneDay.from, '2026-11-29');
  assert.equal(oneDay.to, '2026-11-29');
  assert.equal(oneDay.granularity, 'hari');
  assert.equal(oneDay.label, '29 November 2026');

  assert.throws(
    () => resolvePeriod('kustom', { from: '2026-11-20', to: '2026-11-19' }, '2026-11-29'),
    RangeError,
  );
  assert.throws(
    () => resolvePeriod('kustom', { from: '2026-11-01', to: '2026-11-30' }, '2026-11-29'),
    RangeError,
  );
  assert.throws(
    () => resolvePeriod('kustom', { from: '2025-01-01', to: '2026-11-29' }, '2026-11-29'),
    RangeError,
  );
  assert.equal(MAX_CUSTOM_DAYS, 366);
});

test('Februari kabisat dan rentang satu hari tetap inklusif', () => {
  const leap = resolvePeriod('bulan', { month: '2024-02' }, '2024-03-01');
  assert.equal(leap.to, '2024-02-29');
  const report = buildPeriodReport([
    item({ id: '1', type: 'expense', amount: 29, date: '2024-02-29' }),
  ], leap.from, leap.to, false);
  assert.equal(report.dayCount, 29);
  assert.equal(report.dailyExpense.length, 29);
  assert.equal(report.dailyExpense[28], 29);
  assert.equal(report.averageDaily, 1);
});

test('monthsInRange melintasi pergantian tahun', () => {
  assert.deepEqual(monthsInRange('2025-11-30', '2026-02-01'), ['2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(monthsInRange('2025-12-31', '2025-12-31'), ['2025-12']);
  assert.deepEqual(monthsInRange('2026-01-02', '2026-01-01'), []);
});

test('granularity mengikuti batas 31, 92, dan 366 hari', () => {
  const day31 = resolvePeriod('kustom', { from: '2026-01-01', to: '2026-01-31' }, '2026-12-31');
  const day32 = resolvePeriod('kustom', { from: '2026-01-01', to: '2026-02-01' }, '2026-12-31');
  const day92 = resolvePeriod('kustom', { from: '2026-01-01', to: '2026-04-02' }, '2026-12-31');
  const day93 = resolvePeriod('kustom', { from: '2026-01-01', to: '2026-04-03' }, '2026-12-31');
  assert.equal(day31.granularity, 'hari');
  assert.equal(day32.granularity, 'minggu');
  assert.equal(day92.granularity, 'minggu');
  assert.equal(day93.granularity, 'bulan');
});

test('bucket minggu dimulai Senin dan menutup hari terakhir rentang', () => {
  const buckets = bucketize([], '2026-11-04', '2026-11-18', 'minggu');
  assert.equal(buckets.length, 3);
  for (const bucket of buckets) {
    const day = new Date(`${bucket.key}T00:00:00Z`).getUTCDay();
    assert.equal(day, 1, `bucket ${bucket.key} bukan Senin`);
  }
  assert.equal(buckets[0].from, '2026-11-04');
  assert.equal(buckets[0].to, '2026-11-08');
  assert.equal(buckets.at(-1)?.from, '2026-11-16');
  assert.equal(buckets.at(-1)?.to, '2026-11-18');
});

test('total bucket sama dengan total laporan untuk tiga granularity', () => {
  const items: HistoryItem[] = [
    item({ id: '1', type: 'income', amount: 500, date: '2026-01-02' }),
    item({ id: '2', type: 'expense', amount: 120, date: '2026-01-02' }),
    item({ id: '3', type: 'expense', amount: 80, date: '2026-02-10' }),
    item({ id: '4', type: 'transfer', amount: 999, date: '2026-02-11' }),
    item({ id: '5', type: 'expense', amount: 70, date: '2026-03-20' }),
  ];
  const cases: Array<{ from: string; to: string; granularity: 'hari' | 'minggu' | 'bulan'; count: number }> = [
    { from: '2026-01-01', to: '2026-01-10', granularity: 'hari', count: 10 },
    { from: '2026-01-01', to: '2026-02-28', granularity: 'minggu', count: 9 },
    { from: '2026-01-01', to: '2026-03-31', granularity: 'bulan', count: 3 },
  ];
  for (const range of cases) {
    const buckets = bucketize(items, range.from, range.to, range.granularity);
    const report = buildPeriodReport(items, range.from, range.to, false);
    assert.equal(buckets.length, range.count, `jumlah bucket ${range.granularity}`);
    assert.equal(buckets.reduce((total, bucket) => total + bucket.income, 0), report.income);
    assert.equal(buckets.reduce((total, bucket) => total + bucket.expense, 0), report.expense);
    assert.ok(finite(buckets.flatMap((bucket) => [bucket.income, bucket.expense])));
  }
});

test('bucket kosong dan laporan kosong tidak menghasilkan NaN', () => {
  const range = resolvePeriod('kustom', { from: '2026-02-01', to: '2026-02-01' }, '2026-11-29');
  const buckets = bucketize([], range.from, range.to, range.granularity);
  const report = buildPeriodReport([], range.from, range.to, false);
  assert.equal(buckets.length, 1);
  assert.deepEqual(buckets[0], {
    key: '2026-02-01',
    label: '1 Feb',
    from: '2026-02-01',
    to: '2026-02-01',
    income: 0,
    expense: 0,
  });
  assert.ok(finite([
    report.income,
    report.expense,
    report.net,
    report.averageDaily,
    ...report.dailyExpense,
    ...buckets.flatMap((bucket) => [bucket.income, bucket.expense]),
  ]));
  assert.equal(report.savingsRate, null);
});
