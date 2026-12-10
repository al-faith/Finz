import test from 'node:test';
import assert from 'node:assert/strict';

import { shiftDate } from '../src/design/dates.ts';
import {
  calculateSavingsGoal,
  deriveMonthlyHabit,
  suggestedMonthly,
  summarizeSavings,
  totalDepositsToPockets,
  validateGoalInput,
  validateTransferToGoal,
  type HabitTransaction,
  type SavingsGoal,
} from '../src/domain/savings.ts';

const TODAY = '2026-12-07';
const POCKET = 'pocket-1';
const START = shiftDate(TODAY, -89);
const OUTSIDE = shiftDate(TODAY, -90);

function transfer(overrides: Partial<HabitTransaction> = {}): HabitTransaction {
  return {
    type: 'transfer',
    amount: 300_000,
    date: TODAY,
    walletId: 'bank',
    toWalletId: POCKET,
    deletedAt: null,
    ...overrides,
  };
}

test('deriveMonthlyHabit tanpa transaksi bernilai nol', () => {
  assert.equal(deriveMonthlyHabit([], POCKET, TODAY), 0);
});

test('deriveMonthlyHabit menjumlah setoran lalu dibagi tiga', () => {
  const transactions = [
    transfer({ amount: 300_000, date: '2026-11-01' }),
    transfer({ amount: 600_000, date: '2026-12-01' }),
    transfer({ amount: 900_000, date: TODAY }),
  ];
  assert.equal(deriveMonthlyHabit(transactions, POCKET, TODAY), 600_000);
});

test('deriveMonthlyHabit mengurangi penarikan dari kantong', () => {
  const transactions = [
    transfer({ amount: 900_000, date: TODAY }),
    transfer({ amount: 300_000, date: '2026-12-02', walletId: POCKET, toWalletId: 'bank' }),
  ];
  assert.equal(deriveMonthlyHabit(transactions, POCKET, TODAY), 200_000);
});

test('deriveMonthlyHabit tidak pernah negatif', () => {
  const transactions = [
    transfer({ amount: 100_000, date: TODAY, walletId: POCKET, toWalletId: 'bank' }),
  ];
  assert.equal(deriveMonthlyHabit(transactions, POCKET, TODAY), 0);
});

test('deriveMonthlyHabit mengabaikan transaksi di luar jendela 90 hari', () => {
  const transactions = [
    transfer({ amount: 900_000, date: OUTSIDE }),
    transfer({ amount: 300_000, date: shiftDate(TODAY, 1) }),
  ];
  assert.equal(deriveMonthlyHabit(transactions, POCKET, TODAY), 0);
});

test('deriveMonthlyHabit memasukkan hari ke-90 dan mengeluarkan hari ke-91', () => {
  const transactions = [
    transfer({ amount: 300_000, date: START }),
    transfer({ amount: 300_000, date: OUTSIDE }),
  ];
  assert.equal(deriveMonthlyHabit(transactions, POCKET, TODAY), 100_000);
});

test('deriveMonthlyHabit mengecualikan transaksi terhapus dan non-transfer', () => {
  const transactions = [
    transfer({ amount: 900_000, date: TODAY, deletedAt: '2026-12-01T00:00:00.000Z' }),
    transfer({ amount: 900_000, date: TODAY, type: 'income' }),
    transfer({ amount: 300_000, date: TODAY, toWalletId: 'other' }),
  ];
  assert.equal(deriveMonthlyHabit(transactions, POCKET, TODAY), 0);
});

test('deriveMonthlyHabit membulatkan hasil pembagian', () => {
  const transactions = [transfer({ amount: 100_000, date: TODAY })];
  assert.equal(deriveMonthlyHabit(transactions, POCKET, TODAY), 33_333);
});

test('suggestedMonthly membagi sisa ke bulan tersisa dan membulatkan ke ribuan', () => {
  assert.equal(suggestedMonthly(8_800_000, TODAY, '2027-09-07'), 978_000);
  assert.equal(suggestedMonthly(0, TODAY, '2027-09-07'), 0);
  assert.equal(suggestedMonthly(1_000_000, TODAY, null), 0);
  assert.equal(suggestedMonthly(1_000_000, TODAY, ''), 0);
});

test('suggestedMonthly memberi minimal satu bulan untuk tenggat lewat', () => {
  assert.equal(suggestedMonthly(1_000_000, TODAY, '2026-11-07'), 1_000_000);
});

test('validateGoalInput menerima masukan yang benar', () => {
  assert.equal(validateGoalInput({ name: 'Laptop', targetAmount: 1, deadline: null }, TODAY), null);
  assert.equal(validateGoalInput({ name: 'Laptop', targetAmount: 5_000_000, deadline: TODAY }, TODAY), null);
  assert.equal(validateGoalInput({ name: 'Laptop', targetAmount: 5_000_000, deadline: '2027-01-01' }, TODAY), null);
});

test('validateGoalInput menolak nama kosong dan lebih dari 80 karakter', () => {
  assert.equal(validateGoalInput({ name: '   ', targetAmount: 1000, deadline: null }, TODAY), 'Nama target wajib diisi.');
  assert.equal(
    validateGoalInput({ name: 'a'.repeat(81), targetAmount: 1000, deadline: null }, TODAY),
    'Nama target maksimal 80 karakter.',
  );
  assert.equal(validateGoalInput({ name: 'a'.repeat(80), targetAmount: 1000, deadline: null }, TODAY), null);
});

test('validateGoalInput menolak target nol, negatif, pecahan, dan NaN', () => {
  const message = 'Target harus bilangan bulat lebih dari nol.';
  assert.equal(validateGoalInput({ name: 'Laptop', targetAmount: 0, deadline: null }, TODAY), message);
  assert.equal(validateGoalInput({ name: 'Laptop', targetAmount: -1, deadline: null }, TODAY), message);
  assert.equal(validateGoalInput({ name: 'Laptop', targetAmount: 10.5, deadline: null }, TODAY), message);
  assert.equal(validateGoalInput({ name: 'Laptop', targetAmount: Number.NaN, deadline: null }, TODAY), message);
});

test('validateGoalInput menolak tenggat sebelum hari ini', () => {
  assert.equal(
    validateGoalInput({ name: 'Laptop', targetAmount: 1000, deadline: '2026-12-06' }, TODAY),
    'Tenggat tidak boleh sebelum hari ini.',
  );
});

test('validateTransferToGoal menolak nominal nol, negatif, pecahan, dan NaN', () => {
  const message = 'Nominal harus bilangan bulat lebih dari nol.';
  for (const amount of [0, -1, 10.5, Number.NaN]) {
    assert.equal(validateTransferToGoal({ amount, balance: 1_000_000, direction: 'deposit' }), message);
  }
});

test('validateTransferToGoal menolak tarik melebihi saldo kantong', () => {
  assert.equal(
    validateTransferToGoal({ amount: 300_000, balance: 200_000, direction: 'withdraw' }),
    'Nominal tarik melebihi saldo tabungan.',
  );
  assert.equal(validateTransferToGoal({ amount: 200_000, balance: 200_000, direction: 'withdraw' }), null);
  assert.equal(validateTransferToGoal({ amount: 300_000, balance: 0, direction: 'deposit' }), null);
});

test('totalDepositsToPockets hanya menjumlah setoran aktif ke kantong dalam rentang', () => {
  const pockets = new Set(['pocket-1', 'pocket-2']);
  const transactions: HabitTransaction[] = [
    transfer({ amount: 100_000, date: '2026-11-01', toWalletId: 'pocket-1' }),
    transfer({ amount: 200_000, date: '2026-12-01', toWalletId: 'pocket-2' }),
    transfer({ amount: 900_000, date: '2026-12-01', walletId: 'pocket-1', toWalletId: 'bank' }),
    transfer({ type: 'expense', amount: 900_000, date: '2026-12-01' }),
    transfer({ amount: 900_000, date: '2026-12-01', toWalletId: 'pocket-1', deletedAt: '2026-12-02T00:00:00.000Z' }),
    transfer({ amount: 900_000, date: '2026-10-01', toWalletId: 'pocket-1' }),
    transfer({ amount: 900_000, date: '2026-12-07', toWalletId: 'pocket-1' }),
    transfer({ amount: 900_000, date: '2026-12-08', toWalletId: 'pocket-1' }),
  ];
  assert.equal(totalDepositsToPockets(transactions, pockets, '2026-12-01', '2026-12-07'), 1_100_000);
  assert.equal(totalDepositsToPockets([], pockets, '2026-12-01', '2026-12-07'), 0);
});

test('summarizeSavings menjumlah saran bulanan seluruh target', () => {
  const goals: SavingsGoal[] = [
    { id: 'a', name: 'A', target: 12_000_000, collected: 0, deadline: '2027-12-07', monthlyHabit: 500_000 },
    { id: 'b', name: 'B', target: 1_000_000, collected: 1_000_000, deadline: '2027-12-07', monthlyHabit: 500_000 },
  ];
  assert.equal(summarizeSavings(goals, TODAY).suggestedTotal, 1_000_000);
});

test('calculateSavingsGoal target tanpa tenggat tidak pernah dicap terlambat', () => {
  const metrics = calculateSavingsGoal(
    { id: 'flex', name: 'Tabungan bebas', target: 10_000_000, collected: 1_000_000, deadline: '', monthlyHabit: 500_000 },
    TODAY,
  );
  assert.equal(metrics.lateMonths, 0);
  assert.equal(metrics.status, 'Di jalur');
  assert.equal(metrics.suggestedMonthly, 0);
  assert.equal(metrics.projectedMonths, 18);
});
