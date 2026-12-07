import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSnapshot } from '../src/data/cloud-mapper.ts';
import { isCashflowTransaction, periodSummary } from '../src/data/v2/money.ts';
import type {
  Budget,
  Category,
  Goal,
  Transaction,
  Wallet,
} from '../src/data/v2/models.ts';
import { calculateSavingsGoal } from '../src/domain/savings.ts';

const CREATED = '2026-12-01T00:00:00.000Z';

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

function category(overrides: Partial<Category> & Pick<Category, 'id' | 'name'>): Category {
  return {
    type: 'expense',
    icon: 'tag',
    color: '#000000',
    isDefault: false,
    archived: false,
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
    categoryId: 'category_food',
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

function budget(overrides: Partial<Budget> & Pick<Budget, 'id' | 'categoryId' | 'monthlyLimit'>): Budget {
  return {
    deletedAt: null,
    version: 1,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

function goal(overrides: Partial<Goal> & Pick<Goal, 'id' | 'title' | 'targetAmount'>): Goal {
  return {
    deadline: '2027-12-31',
    status: 'active',
    deletedAt: null,
    version: 1,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

const WALLETS = [
  wallet({ id: 'cash', type: 'cash', name: 'Tunai', balance: 100_000 }),
  wallet({ id: 'bank', type: 'bank', name: 'Bank', balance: 200_000 }),
  wallet({ id: 'ewallet', type: 'ewallet', name: 'E-wallet', balance: 300_000 }),
  wallet({ id: 'credit', type: 'credit', name: 'Kartu kredit', balance: -50_000 }),
  wallet({ id: 'investment', type: 'investment', name: 'Investasi', balance: 400_000 }),
  wallet({ id: 'savings_a', type: 'savings', name: 'Kantong A', balance: 500_000, goalId: 'goal_a' }),
  wallet({ id: 'archived', type: 'bank', name: 'Arsip', balance: 999_000, archived: true }),
  wallet({ id: 'deleted', type: 'cash', name: 'Terhapus', balance: 999_000, deletedAt: CREATED }),
];

test('mapper memetakan dompet aktif non-savings dan menyembunyikan arsip/terhapus', () => {
  const { snapshot, monthTruncated } = buildSnapshot({
    today: '2026-12-02',
    profile: { id: 'uid_alice', displayName: 'Alice' },
    wallets: WALLETS,
    categories: [],
    budgets: [],
    goals: [],
    monthTransactions: [],
    truncated: false,
  });

  assert.equal(monthTruncated, false);
  assert.deepEqual(snapshot.profile, { id: 'uid_alice', displayName: 'Alice' });
  assert.deepEqual(snapshot.wallets, [
    { id: 'cash', name: 'Tunai', kind: 'Tunai', balance: 100_000 },
    { id: 'bank', name: 'Bank', kind: 'Bank', balance: 200_000 },
    { id: 'ewallet', name: 'E-wallet', kind: 'E-wallet', balance: 300_000 },
    { id: 'credit', name: 'Kartu kredit', kind: 'Bank', balance: -50_000 },
    { id: 'investment', name: 'Investasi', kind: 'Bank', balance: 400_000 },
  ]);
});

test('mapper menamai transaksi dari description dan menandai saldo awal', () => {
  const { snapshot } = buildSnapshot({
    today: '2026-12-02',
    profile: { id: 'uid_alice', displayName: null },
    wallets: WALLETS,
    categories: [category({ id: 'category_food', name: 'Makan' })],
    budgets: [],
    goals: [],
    monthTransactions: [
      transaction({ id: 'opening', type: 'income', amount: 1_000_000, walletId: 'bank', categoryId: 'saldo-awal', date: '2026-12-01', description: 'Saldo awal' }),
      transaction({ id: 'food', type: 'expense', amount: 25_000, walletId: 'cash', date: '2026-12-02', description: 'Makan siang' }),
      transaction({ id: 'deleted', type: 'expense', amount: 99_000, walletId: 'cash', date: '2026-12-02', deletedAt: CREATED, version: 2 }),
    ],
    truncated: true,
  });

  assert.equal(snapshot.profile.id, 'uid_alice');
  assert.equal(snapshot.profile.displayName, 'Sahabat');
  assert.equal(snapshot.transactions.length, 2);
  assert.deepEqual(snapshot.transactions[0], {
    id: 'opening',
    title: 'Saldo awal',
    categoryId: 'saldo-awal',
    walletId: 'bank',
    toWalletId: null,
    type: 'income',
    amount: 1_000_000,
    date: '2026-12-01',
    isOpeningBalance: true,
  });
  assert.equal(snapshot.transactions[1].isOpeningBalance, false);
  assert.equal(snapshot.transactions[1].title, 'Makan siang');
});

test('mapper menyembunyikan kategori saldo awal dan kategori terhapus', () => {
  const { snapshot } = buildSnapshot({
    today: '2026-12-02',
    profile: { id: 'uid_alice', displayName: 'Alice' },
    wallets: [],
    categories: [
      category({ id: 'category_food', name: 'Makan' }),
      category({ id: 'saldo-awal', name: 'Saldo awal', type: 'income' }),
      category({ id: 'deleted', name: 'Terhapus', deletedAt: CREATED, version: 2 }),
    ],
    budgets: [],
    goals: [],
    monthTransactions: [],
    truncated: false,
  });

  assert.deepEqual(snapshot.categories, [{ id: 'category_food', name: 'Makan', type: 'expense' }]);
});

test('mapper menghitung spent anggaran hanya dari pengeluaran kategori itu', () => {
  const { snapshot, monthTruncated } = buildSnapshot({
    today: '2026-12-02',
    profile: { id: 'uid_alice', displayName: 'Alice' },
    wallets: [],
    categories: [category({ id: 'category_food', name: 'Makan' })],
    budgets: [
      budget({ id: 'budget_food', categoryId: 'category_food', monthlyLimit: 500_000 }),
      budget({ id: 'budget_orphan', categoryId: 'category_missing', monthlyLimit: 100_000 }),
    ],
    goals: [],
    monthTransactions: [
      transaction({ id: 'food_1', type: 'expense', amount: 100_000, walletId: 'cash', date: '2026-12-01' }),
      transaction({ id: 'food_2', type: 'expense', amount: 50_000, walletId: 'e_wallet', date: '2026-12-02' }),
      transaction({ id: 'food_income', type: 'income', amount: 900_000, walletId: 'cash', date: '2026-12-02' }),
      transaction({ id: 'opening', type: 'expense', amount: 700_000, walletId: 'cash', categoryId: 'saldo-awal', date: '2026-12-01' }),
      transaction({ id: 'other', type: 'expense', amount: 20_000, walletId: 'cash', categoryId: 'category_other', date: '2026-12-02' }),
      transaction({ id: 'deleted', type: 'expense', amount: 30_000, walletId: 'cash', date: '2026-12-02', deletedAt: CREATED, version: 2 }),
    ],
    truncated: true,
  });

  assert.equal(monthTruncated, true);
  assert.deepEqual(snapshot.budgets, [
    { id: 'budget_food', name: 'Makan', spent: 150_000, limit: 500_000 },
    { id: 'budget_orphan', name: 'Tanpa kategori', spent: 0, limit: 100_000 },
  ]);
});

test('mapper mengambil collected goal dari saldo kantong dan monthlyHabit nol aman dihitung', () => {
  const { snapshot } = buildSnapshot({
    today: '2026-12-02',
    profile: { id: 'uid_alice', displayName: 'Alice' },
    wallets: [
      wallet({ id: 'savings_a1', type: 'savings', balance: 300_000, goalId: 'goal_a' }),
      wallet({ id: 'savings_a2', type: 'savings', balance: 200_000, goalId: 'goal_a' }),
      wallet({ id: 'savings_b', type: 'savings', balance: 900_000, goalId: 'goal_b' }),
    ],
    categories: [],
    budgets: [],
    goals: [
      goal({ id: 'goal_a', title: 'Laptop', targetAmount: 10_000_000, deadline: '2027-06-30' }),
      goal({ id: 'goal_b', title: 'Liburan', targetAmount: 5_000_000, deadline: null }),
    ],
    monthTransactions: [],
    truncated: false,
  });

  assert.deepEqual(snapshot.savingsGoals, [
    {
      id: 'goal_a',
      name: 'Laptop',
      target: 10_000_000,
      collected: 500_000,
      deadline: '2027-06-30',
      monthlyHabit: 0,
      pocketWalletId: 'savings_a1',
      status: 'active',
      createdAt: CREATED,
    },
    {
      id: 'goal_b',
      name: 'Liburan',
      target: 5_000_000,
      collected: 900_000,
      deadline: '',
      monthlyHabit: 0,
      pocketWalletId: 'savings_b',
      status: 'active',
      createdAt: CREATED,
    },
  ]);
  const metrics = calculateSavingsGoal(snapshot.savingsGoals[0], snapshot.today);
  assert.equal(metrics.status, 'tanpa-proyeksi');
  assert.equal(metrics.projectedDate, null);
  assert.equal(metrics.suggestedMonthly, 1_584_000);
});

test('buildSnapshot saldo awal 20.000 bukan pemasukan dan tidak masuk filter Pemasukan', () => {
  const { snapshot } = buildSnapshot({
    today: '2026-12-02',
    profile: { id: 'uid_alice', displayName: 'Alice' },
    wallets: [wallet({ id: 'cash', type: 'cash', name: 'Tunai', balance: 20_000 })],
    categories: [],
    budgets: [],
    goals: [],
    monthTransactions: [transaction({
      id: 'opening',
      type: 'income',
      amount: 20_000,
      walletId: 'cash',
      categoryId: 'saldo-awal',
      date: '2026-12-01',
      description: 'Saldo awal',
    })],
    truncated: false,
  });

  assert.equal(snapshot.wallets[0].balance, 20_000);
  const summary = periodSummary(snapshot.transactions, false, snapshot.today);
  assert.equal(summary.income, 0);
  assert.deepEqual(
    snapshot.transactions.filter((item) => item.type === 'income' && isCashflowTransaction(item)),
    [],
  );
});
