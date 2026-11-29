import test from 'node:test';
import assert from 'node:assert/strict';

import { DEMO_SAVINGS_GOALS, DEMO_TODAY } from '../src/data/demo-data.ts';
import { calculateSavingsGoal, summarizeSavings } from '../src/domain/savings.ts';

test('Laptop: sisa, saran setoran, proyeksi, dan status dihitung dari data demo', () => {
  const metrics = calculateSavingsGoal(DEMO_SAVINGS_GOALS[0], DEMO_TODAY);

  assert.equal(metrics.remaining, 8_800_000);
  assert.equal(metrics.monthsRemaining, 9);
  assert.equal(metrics.suggestedMonthly, 978_000);
  assert.equal(metrics.projectedMonths, 11);
  assert.equal(metrics.projectedDate, '2027-10-29');
  assert.equal(metrics.lateMonths, 2);
  assert.equal(metrics.progress, 41);
  assert.equal(metrics.status, 'Agak terlambat');
});

test('Dana darurat: proyeksi sebelum tenggat berarti di jalur', () => {
  const metrics = calculateSavingsGoal(DEMO_SAVINGS_GOALS[1], DEMO_TODAY);

  assert.equal(metrics.remaining, 17_500_000);
  assert.equal(metrics.monthsRemaining, 16);
  assert.equal(metrics.suggestedMonthly, 1_094_000);
  assert.equal(metrics.projectedMonths, 15);
  assert.equal(metrics.projectedDate, '2028-02-29');
  assert.equal(metrics.lateMonths, 0);
  assert.equal(metrics.progress, 42);
  assert.equal(metrics.status, 'Di jalur');
});

test('Liburan: selisih lebih dari dua bulan berarti terlambat', () => {
  const metrics = calculateSavingsGoal(DEMO_SAVINGS_GOALS[2], DEMO_TODAY);

  assert.equal(metrics.remaining, 4_600_000);
  assert.equal(metrics.monthsRemaining, 7);
  assert.equal(metrics.suggestedMonthly, 658_000);
  assert.equal(metrics.projectedMonths, 12);
  assert.equal(metrics.projectedDate, '2027-11-29');
  assert.equal(metrics.lateMonths, 5);
  assert.equal(metrics.progress, 43);
  assert.equal(metrics.status, 'Terlambat');
});

test('tiga target demo memiliki tiga status berbeda dan total konsisten', () => {
  const summary = summarizeSavings(DEMO_SAVINGS_GOALS, DEMO_TODAY);

  assert.deepEqual(
    new Set(summary.rows.map((row) => row.metrics.status)),
    new Set(['Di jalur', 'Agak terlambat', 'Terlambat']),
  );
  assert.equal(summary.totalCollected, 22_100_000);
  assert.equal(summary.totalTarget, 53_000_000);
  assert.equal(summary.activeCount, 3);
  assert.equal(summary.progress, 42);
});
