import test from 'node:test';
import assert from 'node:assert/strict';

import { calculateSavingsGoal, type SavingsGoal } from '../src/domain/savings.ts';

const TODAY = '2026-12-02';

function goal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'goal-1',
    name: 'Dana darurat',
    target: 10_000_000,
    collected: 2_000_000,
    deadline: '2027-06-30',
    monthlyHabit: 0,
    ...overrides,
  };
}

function assertFiniteMetrics(metrics: ReturnType<typeof calculateSavingsGoal>) {
  assert.ok(Number.isFinite(metrics.remaining));
  assert.ok(Number.isFinite(metrics.monthsRemaining));
  assert.ok(Number.isFinite(metrics.suggestedMonthly));
  assert.ok(Number.isFinite(metrics.progress));
}

test('tanpa riwayat setoran tidak melempar dan tidak menghasilkan NaN/Infinity', () => {
  const metrics = calculateSavingsGoal(goal(), TODAY);

  assert.equal(metrics.status, 'tanpa-proyeksi');
  assert.equal(metrics.projectedMonths, null);
  assert.equal(metrics.projectedDate, null);
  assert.equal(metrics.remaining, 8_000_000);
  assert.equal(metrics.suggestedMonthly, 1_334_000);
  assertFiniteMetrics(metrics);
});

test('tanpa riwayat dengan sisa nol tidak menyarankan setoran', () => {
  const metrics = calculateSavingsGoal(goal({ collected: 10_000_000 }), TODAY);

  assert.equal(metrics.status, 'tanpa-proyeksi');
  assert.equal(metrics.remaining, 0);
  assert.equal(metrics.suggestedMonthly, 0);
  assertFiniteMetrics(metrics);
});

test('tanpa tenggat tidak memberi saran setoran', () => {
  const metrics = calculateSavingsGoal(goal({ deadline: '' }), TODAY);

  assert.equal(metrics.status, 'tanpa-proyeksi');
  assert.equal(metrics.monthsRemaining, 0);
  assert.equal(metrics.suggestedMonthly, 0);
  assert.equal(metrics.projectedDate, null);
  assertFiniteMetrics(metrics);
});

test('tenggat sudah lewat tetap tanpa proyeksi dan saran dihitung dari sisa', () => {
  const metrics = calculateSavingsGoal(goal({ deadline: '2026-09-30' }), TODAY);

  assert.equal(metrics.status, 'tanpa-proyeksi');
  assert.equal(metrics.monthsRemaining, 1);
  assert.equal(metrics.suggestedMonthly, 8_000_000);
  assert.equal(metrics.projectedDate, null);
  assertFiniteMetrics(metrics);
});
