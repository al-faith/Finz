import test from 'node:test';
import assert from 'node:assert/strict';

import type { FinanceSnapshot } from '../src/data/repository.ts';
import { isCashflowTransaction, periodSummary } from '../src/data/v2/money.ts';

test('snapshot saldo awal 20.000 bukan pemasukan dan tidak masuk filter Pemasukan', () => {
  const snapshot: FinanceSnapshot = {
    today: '2026-12-03',
    profile: { id: 'user_1', displayName: 'Sahabat' },
    wallets: [{ id: 'wallet_1', name: 'Tunai', kind: 'Tunai', balance: 20_000 }],
    categories: [{ id: 'saldo-awal', name: 'Saldo awal', type: 'income' }],
    transactions: [
      {
        id: 'opening',
        title: 'Saldo awal',
        categoryId: 'saldo-awal',
        walletId: 'wallet_1',
        type: 'income',
        amount: 20_000,
        date: '2026-12-03',
        isOpeningBalance: true,
      },
    ],
    budgets: [],
    savingsGoals: [],
  };

  const summary = periodSummary(snapshot.transactions, false, snapshot.today);
  const balance = snapshot.wallets.reduce((total, wallet) => total + wallet.balance, 0);
  const incomeRows = snapshot.transactions.filter(
    (transaction) => transaction.type === 'income' && isCashflowTransaction(transaction),
  );

  assert.equal(summary.income, 0);
  assert.equal(summary.expense, 0);
  assert.equal(summary.cashFlow, 0);
  assert.equal(summary.savingsRate, 0);
  assert.equal(summary.averageDailyExpense, 0);
  assert.equal(balance, 20_000);
  assert.deepEqual(incomeRows, []);
});

test('periodSummary dan filter memakai aturan saldo awal yang sama', () => {
  const transactions = [
    {
      id: 'salary',
      title: 'Gaji',
      categoryId: 'salary',
      walletId: 'wallet_1',
      type: 'income' as const,
      amount: 100_000,
      date: '2026-12-02',
    },
    {
      id: 'opening',
      title: 'Saldo awal',
      categoryId: 'saldo-awal',
      walletId: 'wallet_1',
      type: 'income' as const,
      amount: 20_000,
      date: '2026-12-01',
    },
    {
      id: 'food',
      title: 'Makan',
      categoryId: 'food',
      walletId: 'wallet_1',
      type: 'expense' as const,
      amount: 40_000,
      date: '2026-12-03',
    },
    {
      id: 'transfer',
      title: 'Pindah dana',
      categoryId: null,
      walletId: 'wallet_1',
      toWalletId: 'wallet_2',
      type: 'transfer' as const,
      amount: 30_000,
      date: '2026-12-03',
    },
  ];

  const summary = periodSummary(transactions, false, '2026-12-03');
  const incomeRows = transactions.filter(
    (transaction) => transaction.type === 'income' && isCashflowTransaction(transaction),
  );
  const expenseRows = transactions.filter(
    (transaction) => transaction.type === 'expense' && isCashflowTransaction(transaction),
  );

  assert.equal(summary.income, 100_000);
  assert.equal(summary.expense, 40_000);
  assert.equal(summary.cashFlow, 60_000);
  assert.equal(summary.savingsRate, 0.6);
  assert.equal(summary.averageDailyExpense, Math.round(40_000 / 3));
  assert.deepEqual(incomeRows.map((transaction) => transaction.id), ['salary']);
  assert.deepEqual(expenseRows.map((transaction) => transaction.id), ['food']);
});
