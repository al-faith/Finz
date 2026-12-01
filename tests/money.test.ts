import test from 'node:test';
import assert from 'node:assert/strict';

import { OPENING_BALANCE_CATEGORY_ID, selectableCategories } from '../src/data/v2/defaults.ts';
import type { Budget, Goal, Transaction, Wallet } from '../src/data/v2/models.ts';
import {
  averageDailyExpense,
  availableBalance,
  canArchiveSavingsWallet,
  canCloseGoal,
  deleteDeltas,
  editDeltas,
  elapsedDaysInMonth,
  formatIDR,
  goalCollected,
  isNonNegativeInteger,
  isPositiveInteger,
  monthBounds,
  periodSummary,
  projectedMonthlyExpense,
  recomputeBalance,
  remainingBudget,
  restoreDeltas,
  safeSpendable,
  savedBalance,
  summarizePeriod,
  transactionDeltas,
  walletDelta,
  type WalletDelta,
} from '../src/data/v2/money.ts';

const CREATED = '2026-11-01T00:00:00.000Z';

function wallet(overrides: Partial<Wallet> & Pick<Wallet, 'id' | 'type'>): Wallet {
  return {
    name: 'Dompet uji',
    type: 'cash',
    balance: 0,
    currency: 'IDR',
    color: '#000000',
    icon: 'wallet',
    archived: false,
    sortOrder: 0,
    goalId: null,
    deletedAt: null,
    version: 1,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

function transaction(overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount' | 'walletId' | 'date'>): Transaction {
  return {
    toWalletId: null,
    categoryId: 'cat_food',
    note: null,
    source: 'manual',
    description: 'Transaksi uji',
    payment: null,
    deletedAt: null,
    version: 1,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

function goal(overrides: Partial<Goal> & Pick<Goal, 'id'>): Goal {
  return {
    title: 'Target uji',
    targetAmount: 1000000,
    deadline: null,
    status: 'active',
    deletedAt: null,
    version: 1,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

function budget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'budget_food',
    categoryId: 'cat_food',
    monthlyLimit: 300000,
    deletedAt: null,
    version: 1,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

function deltaMap(deltas: readonly WalletDelta[]): Record<string, number> {
  return Object.fromEntries(deltas.map((item) => [item.walletId, item.delta]));
}

function applyDeltas(balances: Map<string, number>, deltas: readonly WalletDelta[]): void {
  for (const item of deltas) {
    balances.set(item.walletId, (balances.get(item.walletId) ?? 0) + item.delta);
  }
}

const walletCash = wallet({ id: 'wallet_cash', type: 'cash' });
const walletBank = wallet({ id: 'wallet_bank', type: 'bank', sortOrder: 1 });
const walletSavings = wallet({ id: 'wallet_savings', type: 'savings', goalId: 'goal_a', sortOrder: 2 });

test('walletDelta menghitung pemasukan, pengeluaran, transfer, dan dompet tak terkait', () => {
  const income = transaction({ id: 't_income', type: 'income', amount: 200000, walletId: walletCash.id, date: '2026-11-02' });
  const expense = transaction({ id: 't_expense', type: 'expense', amount: 50000, walletId: walletCash.id, date: '2026-11-03' });
  const transfer = transaction({
    id: 't_transfer',
    type: 'transfer',
    amount: 75000,
    walletId: walletCash.id,
    toWalletId: walletBank.id,
    categoryId: null,
    date: '2026-11-04',
  });

  assert.equal(walletDelta(income, walletCash.id), 200000);
  assert.equal(walletDelta(income, walletBank.id), 0);
  assert.equal(walletDelta(expense, walletCash.id), -50000);
  assert.equal(walletDelta(transfer, walletCash.id), -75000);
  assert.equal(walletDelta(transfer, walletBank.id), 75000);
});

test('transaksi terhapus tidak memberi delta', () => {
  const deleted = transaction({
    id: 't_deleted',
    type: 'expense',
    amount: 90000,
    walletId: walletCash.id,
    date: '2026-11-05',
    deletedAt: '2026-11-06T00:00:00.000Z',
    version: 2,
  });

  assert.equal(walletDelta(deleted, walletCash.id), 0);
  assert.deepEqual(transactionDeltas(deleted), []);
});

test('transfer ke dan dari savings memakai delta dompet yang sama', () => {
  const deposit = transaction({
    id: 't_deposit',
    type: 'transfer',
    amount: 300000,
    walletId: walletBank.id,
    toWalletId: walletSavings.id,
    categoryId: null,
    date: '2026-11-06',
  });
  const withdrawal = transaction({
    id: 't_withdraw',
    type: 'transfer',
    amount: 100000,
    walletId: walletSavings.id,
    toWalletId: walletBank.id,
    categoryId: null,
    date: '2026-11-07',
  });

  assert.equal(walletDelta(deposit, walletSavings.id), 300000);
  assert.equal(walletDelta(deposit, walletBank.id), -300000);
  assert.equal(walletDelta(withdrawal, walletSavings.id), -100000);
  assert.equal(walletDelta(withdrawal, walletBank.id), 100000);
});

test('recomputeBalance menghitung semua transaksi aktif, termasuk tanggal masa depan, dari nol', () => {
  const transactions = [
    transaction({ id: 't_past', type: 'income', amount: 100000, walletId: walletCash.id, date: '2026-10-01' }),
    transaction({ id: 't_future', type: 'expense', amount: 40000, walletId: walletCash.id, date: '2026-12-31' }),
    transaction({
      id: 't_deleted',
      type: 'expense',
      amount: 500000,
      walletId: walletCash.id,
      date: '2026-11-15',
      deletedAt: '2026-11-16T00:00:00.000Z',
      version: 2,
    }),
  ];

  assert.equal(recomputeBalance({ ...walletCash, balance: 999999 }, transactions), 60000);
});

test('editDeltas membalik delta lama dan menerapkan delta baru', () => {
  const oldExpense = transaction({ id: 't_edit', type: 'expense', amount: 100000, walletId: walletCash.id, date: '2026-11-08' });
  const newExpense = { ...oldExpense, amount: 150000, walletId: walletBank.id, version: 2 };

  assert.deepEqual(deltaMap(editDeltas(oldExpense, newExpense)), {
    [walletCash.id]: 100000,
    [walletBank.id]: -150000,
  });

  const newIncome = { ...oldExpense, type: 'income' as const, amount: 100000, version: 3 };
  assert.deepEqual(deltaMap(editDeltas(oldExpense, newIncome)), {
    [walletCash.id]: 200000,
  });

  const oldTransfer = transaction({
    id: 't_transfer_edit',
    type: 'transfer',
    amount: 100000,
    walletId: walletCash.id,
    toWalletId: walletBank.id,
    categoryId: null,
    date: '2026-11-09',
  });
  const newTransfer = {
    ...oldTransfer,
    amount: 80000,
    toWalletId: walletSavings.id,
    version: 2,
  };
  assert.deepEqual(deltaMap(editDeltas(oldTransfer, newTransfer)), {
    [walletCash.id]: 20000,
    [walletBank.id]: -100000,
    [walletSavings.id]: 80000,
  });
});

test('deleteDeltas membalik dan restoreDeltas menerapkan lagi', () => {
  const active = transaction({
    id: 't_lifecycle',
    type: 'transfer',
    amount: 100000,
    walletId: walletCash.id,
    toWalletId: walletBank.id,
    categoryId: null,
    date: '2026-11-10',
  });
  const balances = new Map<string, number>([
    [walletCash.id, 0],
    [walletBank.id, 0],
  ]);
  applyDeltas(balances, transactionDeltas(active));
  assert.deepEqual(Object.fromEntries(balances), { [walletCash.id]: -100000, [walletBank.id]: 100000 });

  applyDeltas(balances, deleteDeltas(active));
  assert.deepEqual(Object.fromEntries(balances), { [walletCash.id]: 0, [walletBank.id]: 0 });

  const deleted = { ...active, deletedAt: '2026-11-11T00:00:00.000Z', version: 2 };
  const restored = { ...deleted, deletedAt: null, version: 3 };
  assert.deepEqual(deleteDeltas(deleted), []);
  assert.deepEqual(restoreDeltas(restored), []);
  applyDeltas(balances, restoreDeltas(deleted));
  assert.deepEqual(Object.fromEntries(balances), { [walletCash.id]: -100000, [walletBank.id]: 100000 });
});

test('availableBalance mengecualikan savings, terhapus, dan arsip', () => {
  const wallets = [
    walletCash,
    walletBank,
    walletSavings,
    wallet({ id: 'wallet_archived', type: 'ewallet', balance: 200000, archived: true }),
    wallet({ id: 'wallet_deleted', type: 'cash', balance: 300000, deletedAt: '2026-11-01T00:00:00.000Z' }),
    wallet({ id: 'wallet_savings_deleted', type: 'savings', goalId: 'goal_a', balance: 400000, deletedAt: '2026-11-01T00:00:00.000Z' }),
  ].map((item) =>
    item.id === walletCash.id
      ? { ...item, balance: 100000 }
      : item.id === walletBank.id
        ? { ...item, balance: 50000 }
        : item.id === walletSavings.id
          ? { ...item, balance: 700000 }
          : item,
  );

  assert.equal(availableBalance(wallets), 150000);
  assert.equal(savedBalance(wallets), 700000);
});

test('goalCollected menjumlahkan dompet savings yang cocok dan aktif', () => {
  const target = goal({ id: 'goal_a' });
  const wallets = [
    wallet({ id: 'savings_a1', type: 'savings', goalId: 'goal_a', balance: 500000 }),
    wallet({ id: 'savings_a2', type: 'savings', goalId: 'goal_a', balance: 250000 }),
    wallet({ id: 'savings_b', type: 'savings', goalId: 'goal_b', balance: 900000 }),
    wallet({ id: 'savings_deleted', type: 'savings', goalId: 'goal_a', balance: 300000, deletedAt: '2026-11-01T00:00:00.000Z' }),
    wallet({ id: 'cash_goal', type: 'cash', goalId: 'goal_a', balance: 999000 }),
  ];

  assert.equal(goalCollected(target, wallets), 750000);
});

test('saldo awal 5.000.000 tidak muncul di pemasukan bulan ini tetapi muncul di saldo', () => {
  const opening = transaction({
    id: 't_opening',
    type: 'income',
    amount: 5000000,
    walletId: walletCash.id,
    categoryId: OPENING_BALANCE_CATEGORY_ID,
    note: 'Saldo awal',
    date: '2026-11-01',
  });
  const rows = [opening];

  const summary = summarizePeriod(rows, '2026-11-01', '2026-11-30');
  assert.equal(summary.income, 0);
  assert.equal(summary.expense, 0);
  assert.equal(summary.transferIn, 0);
  assert.equal(summary.transferOut, 0);
  assert.equal(summary.savingsRate, 0);
  assert.equal(averageDailyExpense(rows, '2026-11-10'), 0);
  assert.equal(projectedMonthlyExpense(rows, '2026-11-10'), 0);
  assert.equal(remainingBudget(budget(), rows, '2026-11-01', '2026-11-30'), 300000);
  assert.equal(recomputeBalance(walletCash, rows), 5000000);
  assert.deepEqual(selectableCategories([{ id: OPENING_BALANCE_CATEGORY_ID }, { id: 'category_food' }]), [
    { id: 'category_food' },
  ]);
});

test('canCloseGoal hanya mengizinkan goal tanpa kantong atau dengan saldo nol', () => {
  const target = goal({ id: 'goal_a' });

  assert.equal(canCloseGoal(target, []), true);
  assert.equal(canCloseGoal(target, [wallet({ id: 'savings_a', type: 'savings', goalId: 'goal_a', balance: 0 })]), true);
  assert.equal(canCloseGoal(target, [wallet({ id: 'savings_a', type: 'savings', goalId: 'goal_a', balance: 250000 })]), false);
  assert.equal(
    canCloseGoal(target, [
      wallet({ id: 'savings_a1', type: 'savings', goalId: 'goal_a', balance: 0 }),
      wallet({ id: 'savings_a2', type: 'savings', goalId: 'goal_a', balance: 1 }),
    ]),
    false,
  );
  assert.equal(canCloseGoal(target, [wallet({ id: 'savings_b', type: 'savings', goalId: 'goal_b', balance: 900000 })]), true);
});

test('canArchiveSavingsWallet hanya mengizinkan kantong savings dengan saldo nol', () => {
  assert.equal(canArchiveSavingsWallet(wallet({ id: 'savings_a', type: 'savings', balance: 0 })), true);
  assert.equal(canArchiveSavingsWallet(wallet({ id: 'savings_a', type: 'savings', balance: 1 })), false);
  assert.equal(canArchiveSavingsWallet(wallet({ id: 'cash_a', type: 'cash', balance: 500000 })), true);
});

test('transfer tidak dihitung sebagai pemasukan atau pengeluaran dan transaksi terhapus diabaikan', () => {
  const rows = [
    transaction({ id: 't1', type: 'income', amount: 100000, walletId: walletCash.id, date: '2026-11-02' }),
    transaction({ id: 't2', type: 'expense', amount: 40000, walletId: walletCash.id, date: '2026-11-03' }),
    transaction({
      id: 't3',
      type: 'expense',
      amount: 900000,
      walletId: walletCash.id,
      date: '2026-11-04',
      deletedAt: '2026-11-05T00:00:00.000Z',
      version: 2,
    }),
    transaction({
      id: 't4',
      type: 'transfer',
      amount: 30000,
      walletId: walletCash.id,
      toWalletId: walletBank.id,
      categoryId: null,
      date: '2026-11-06',
    }),
  ];

  const summary = summarizePeriod(rows, '2026-11-01', '2026-11-30');
  assert.equal(summary.income, 100000);
  assert.equal(summary.expense, 40000);
  assert.equal(summary.transferIn, 30000);
  assert.equal(summary.transferOut, 30000);
  assert.equal(summary.savingsRate, 0.6);
});

test('proyeksi bulanan memakai hari berjalan, bukan total hari', () => {
  const rows = [
    transaction({ id: 't1', type: 'expense', amount: 100000, walletId: walletCash.id, date: '2026-11-01' }),
    transaction({ id: 't2', type: 'expense', amount: 100000, walletId: walletCash.id, date: '2026-11-10' }),
  ];

  assert.equal(elapsedDaysInMonth('2026-11-14'), 14);
  assert.deepEqual(monthBounds('2026-11-14'), { startDate: '2026-11-01', endDate: '2026-11-30' });
  assert.equal(averageDailyExpense(rows, '2026-11-14'), Math.round(200000 / 14));
  assert.equal(projectedMonthlyExpense(rows, '2026-11-14'), Math.round((200000 / 14) * 30));
});

test('periodSummary sama dengan hitungan langsung dan mengecualikan saldo awal', () => {
  const rows = [
    transaction({ id: 't_income', type: 'income', amount: 900000, walletId: walletCash.id, date: '2026-11-02' }),
    transaction({
      id: 't_opening',
      type: 'income',
      amount: 5000000,
      walletId: walletCash.id,
      categoryId: OPENING_BALANCE_CATEGORY_ID,
      date: '2026-11-01',
    }),
    transaction({ id: 't_expense', type: 'expense', amount: 120000, walletId: walletCash.id, date: '2026-11-03' }),
    transaction({
      id: 't_deleted',
      type: 'expense',
      amount: 800000,
      walletId: walletCash.id,
      date: '2026-11-04',
      deletedAt: '2026-11-05T00:00:00.000Z',
      version: 2,
    }),
    transaction({
      id: 't_transfer',
      type: 'transfer',
      amount: 50000,
      walletId: walletCash.id,
      toWalletId: walletBank.id,
      categoryId: null,
      date: '2026-11-05',
    }),
  ];

  const summary = periodSummary(rows, false, '2026-11-14');
  const active = rows.filter((item) => item.deletedAt == null && item.categoryId !== OPENING_BALANCE_CATEGORY_ID);
  const directIncome = active.filter((item) => item.type === 'income').reduce((total, item) => total + item.amount, 0);
  const directExpense = active.filter((item) => item.type === 'expense').reduce((total, item) => total + item.amount, 0);

  assert.equal(summary.income, directIncome);
  assert.equal(summary.expense, directExpense);
  assert.equal(summary.cashFlow, directIncome - directExpense);
  assert.equal(summary.averageDailyExpense, Math.round(directExpense / 14));
  assert.equal(summary.complete, true);
});

test('periodSummary menandai hasil truncated sebagai belum lengkap', () => {
  const summary = periodSummary([], true, '2026-11-14');
  assert.equal(summary.income, 0);
  assert.equal(summary.expense, 0);
  assert.equal(summary.cashFlow, 0);
  assert.equal(summary.averageDailyExpense, 0);
  assert.equal(summary.complete, false);
});

test('sisa anggaran dan dana aman mengabaikan transaksi terhapus', () => {
  const rows = [
    transaction({ id: 't1', type: 'expense', amount: 100000, walletId: walletCash.id, date: '2026-11-03' }),
    transaction({
      id: 't2',
      type: 'expense',
      amount: 500000,
      walletId: walletCash.id,
      date: '2026-11-04',
      deletedAt: '2026-11-05T00:00:00.000Z',
      version: 2,
    }),
  ];

  assert.equal(remainingBudget(budget(), rows, '2026-11-01', '2026-11-30'), 200000);
  assert.equal(safeSpendable(900000, [budget()], rows, '2026-11-01', '2026-11-30'), 700000);
});

test('validasi uang dan format rupiah', () => {
  assert.equal(isPositiveInteger(25000), true);
  assert.equal(isPositiveInteger(0), false);
  assert.equal(isPositiveInteger(25.5), false);
  assert.equal(isNonNegativeInteger(0), true);
  assert.equal(isNonNegativeInteger(-1), false);
  assert.match(formatIDR(25000), /25\.000/);
});

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function oracleBalance(transactions: readonly Transaction[], walletId: string): number {
  let total = 0;
  for (const item of transactions) {
    if (item.deletedAt != null) continue;
    if (item.type === 'income' && item.walletId === walletId) total += item.amount;
    if (item.type === 'expense' && item.walletId === walletId) total -= item.amount;
    if (item.type === 'transfer') {
      if (item.walletId === walletId) total -= item.amount;
      if (item.toWalletId === walletId) total += item.amount;
    }
  }
  return total;
}

function runRandomOracle(seed: number): void {
  const SEED = seed;
  const OPERATIONS = 200;
  const random = mulberry32(SEED);
  const wallets = [walletCash, walletBank, walletSavings];
  const walletById = new Map(wallets.map((item) => [item.id, item]));
  const balances = new Map(wallets.map((item) => [item.id, 0]));
  const transactions: Transaction[] = [];

  const amount = (): number => 1000 * (1 + Math.floor(random() * 100));
  const dateFor = (index: number): string => new Date(Date.UTC(2026, 10, 1 + (index % 28))).toISOString().slice(0, 10);
  const pickWallet = (): Wallet => wallets[Math.floor(random() * wallets.length)];
  const pickSource = (): Wallet => (random() < 0.5 ? wallets[0] : wallets[1]);

  function makeRandom(index: number, forcedTransfer = false): Transaction {
    const type = forcedTransfer ? 'transfer' : (['income', 'expense', 'transfer'] as const)[Math.floor(random() * 3)];
    const walletId = pickWallet().id;
    if (type === 'transfer') {
      let target = pickWallet();
      while (target.id === walletId) target = pickWallet();
      return transaction({
        id: `tx_${index}`,
        type,
        amount: amount(),
        walletId,
        toWalletId: target.id,
        categoryId: null,
        date: dateFor(index),
      });
    }
    return transaction({
      id: `tx_${index}`,
      type,
      amount: amount(),
      walletId,
      toWalletId: null,
      categoryId: 'cat_food',
      date: dateFor(index),
    });
  }

  function makeSavingsDeposit(index: number): Transaction {
    return transaction({
      id: `tx_${index}`,
      type: 'transfer',
      amount: amount(),
      walletId: pickSource().id,
      toWalletId: walletSavings.id,
      categoryId: null,
      date: dateFor(index),
    });
  }

  for (let index = 0; index < OPERATIONS; index += 1) {
    const operation = Math.floor(random() * 6);
    let label = 'create';

    if (operation === 0) {
      const next = makeRandom(index);
      transactions.push(next);
      applyDeltas(balances, transactionDeltas(next));
    } else if (operation === 1) {
      const active = transactions.map((item, position) => ({ item, position })).filter(({ item }) => item.deletedAt == null);
      if (active.length === 0) {
        const next = makeRandom(index);
        transactions.push(next);
        applyDeltas(balances, transactionDeltas(next));
      } else {
        label = 'edit';
        const { item: previous, position } = active[Math.floor(random() * active.length)];
        const type = (['income', 'expense', 'transfer'] as const)[Math.floor(random() * 3)];
        const walletId = pickWallet().id;
        const next =
          type === 'transfer'
            ? (() => {
                let target = pickWallet();
                while (target.id === walletId) target = pickWallet();
                return { ...previous, type, amount: amount(), walletId, toWalletId: target.id, categoryId: null, version: previous.version + 1 };
              })()
            : { ...previous, type, amount: amount(), walletId, toWalletId: null, categoryId: 'cat_food', version: previous.version + 1 };
        applyDeltas(balances, editDeltas(previous, next));
        transactions[position] = next;
      }
    } else if (operation === 2) {
      const active = transactions.map((item, position) => ({ item, position })).filter(({ item }) => item.deletedAt == null);
      if (active.length === 0) {
        const next = makeRandom(index);
        transactions.push(next);
        applyDeltas(balances, transactionDeltas(next));
      } else {
        label = 'delete';
        const { item: previous, position } = active[Math.floor(random() * active.length)];
        applyDeltas(balances, deleteDeltas(previous));
        transactions[position] = { ...previous, deletedAt: dateFor(index), version: previous.version + 1 };
      }
    } else if (operation === 3) {
      const deleted = transactions.map((item, position) => ({ item, position })).filter(({ item }) => item.deletedAt != null);
      if (deleted.length === 0) {
        const next = makeRandom(index);
        transactions.push(next);
        applyDeltas(balances, transactionDeltas(next));
      } else {
        label = 'restore';
        const { item: previous, position } = deleted[Math.floor(random() * deleted.length)];
        applyDeltas(balances, restoreDeltas(previous));
        transactions[position] = { ...previous, deletedAt: null, version: previous.version + 1 };
      }
    } else if (operation === 4) {
      label = 'transfer';
      const next = makeRandom(index, true);
      transactions.push(next);
      applyDeltas(balances, transactionDeltas(next));
    } else {
      label = 'setoran savings';
      const next = makeSavingsDeposit(index);
      transactions.push(next);
      applyDeltas(balances, transactionDeltas(next));
    }

    for (const item of wallets) {
      const oracle = oracleBalance(transactions, item.id);
      const expected = recomputeBalance(walletById.get(item.id)!, transactions);
      assert.equal(balances.get(item.id), oracle, `op ${index} (${label}) oracle wallet ${item.id}`);
      assert.equal(expected, oracle, `op ${index} (${label}) recompute wallet ${item.id}`);
    }

    const totalWallet = wallets.reduce((sum, item) => sum + (balances.get(item.id) ?? 0), 0);
    const activeIncome = transactions.reduce(
      (sum, item) => (item.deletedAt == null && item.type === 'income' ? sum + item.amount : sum),
      0,
    );
    const activeExpense = transactions.reduce(
      (sum, item) => (item.deletedAt == null && item.type === 'expense' ? sum + item.amount : sum),
      0,
    );
    assert.equal(totalWallet, activeIncome - activeExpense, `op ${index} (${label}) invarian total saldo`);
  }

  console.log(`random seed=${SEED} operations=${OPERATIONS} wallets=${wallets.length}`);
}

test('200 operasi acak deterministik (seed 20261201) menjaga oracle dan invarian saldo', () => {
  runRandomOracle(20261201);
});

test('200 operasi acak deterministik (seed 20261202) menjaga oracle dan invarian saldo', () => {
  runRandomOracle(20261202);
});
