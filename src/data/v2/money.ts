import type { Budget, Transaction, Wallet } from './models.ts';

export interface PeriodSummary {
  income: number;
  expense: number;
  transferIn: number;
  transferOut: number;
  savingsRate: number;
}

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function formatIDR(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function transactionDeltaForWallet(transaction: Transaction, walletId: string): number {
  if (transaction.type === 'income') return transaction.walletId === walletId ? transaction.amount : 0;
  if (transaction.type === 'expense') return transaction.walletId === walletId ? -transaction.amount : 0;
  if (transaction.type === 'transfer') {
    if (transaction.walletId === walletId) return -transaction.amount;
    if (transaction.toWalletId === walletId) return transaction.amount;
  }
  return 0;
}

export function walletBalance(wallet: Wallet, transactions: readonly Transaction[], asOfDate?: string): number {
  const legacyOpening = (wallet as Wallet & { openingBalance?: number }).openingBalance;
  const opening = typeof legacyOpening === 'number' ? legacyOpening : wallet.balance;
  const balance = transactions.reduce((total, transaction) => {
    if (asOfDate && transaction.date > asOfDate) return total;
    return total + transactionDeltaForWallet(transaction, wallet.id);
  }, opening);
  return balance;
}

export function totalBalance(wallets: readonly Wallet[], transactions: readonly Transaction[], asOfDate?: string): number {
  return wallets.reduce((total, wallet) => total + walletBalance(wallet, transactions, asOfDate), 0);
}

export function summarizePeriod(transactions: readonly Transaction[], startDate: string, endDate: string): PeriodSummary {
  let income = 0;
  let expense = 0;
  let transferIn = 0;
  let transferOut = 0;

  for (const transaction of transactions) {
    if (transaction.date < startDate || transaction.date > endDate) continue;
    if (transaction.type === 'income') income += transaction.amount;
    if (transaction.type === 'expense') expense += transaction.amount;
    if (transaction.type === 'transfer') {
      transferOut += transaction.amount;
      transferIn += transaction.amount;
    }
  }

  const savingsRate = income > 0 ? (income - expense) / income : 0;
  return { income, expense, transferIn, transferOut, savingsRate };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function elapsedDaysInMonth(today: string): number {
  const date = new Date(`${today}T00:00:00`);
  return Math.max(1, date.getDate());
}

export function monthBounds(today: string): { startDate: string; endDate: string } {
  const date = new Date(`${today}T00:00:00`);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const lastDay = daysInMonth(year, month);
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    startDate: `${year}-${pad(month)}-01`,
    endDate: `${year}-${pad(month)}-${pad(lastDay)}`,
  };
}

export function projectedMonthlyExpense(transactions: readonly Transaction[], today: string): number {
  const { startDate, endDate } = monthBounds(today);
  const summary = summarizePeriod(transactions, startDate, endDate);
  const elapsed = elapsedDaysInMonth(today);
  const totalDays = daysInMonth(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  return Math.round((summary.expense / elapsed) * totalDays);
}

export function averageDailyExpense(transactions: readonly Transaction[], today: string): number {
  const { startDate, endDate } = monthBounds(today);
  const summary = summarizePeriod(transactions, startDate, endDate);
  return Math.round(summary.expense / elapsedDaysInMonth(today));
}

export function remainingBudget(budget: Budget, transactions: readonly Transaction[], startDate: string, endDate: string): number {
  const spent = transactions.reduce((total, transaction) => {
    if (transaction.type !== 'expense') return total;
    if (transaction.categoryId !== budget.categoryId) return total;
    if (transaction.date < startDate || transaction.date > endDate) return total;
    return total + transaction.amount;
  }, 0);
  return Math.max(0, budget.monthlyLimit - spent);
}

export function safeSpendableAmount(
  balance: number,
  budgets: readonly Budget[],
  transactions: readonly Transaction[],
  startDate: string,
  endDate: string,
): number {
  const committed = budgets.reduce((total, budget) => total + remainingBudget(budget, transactions, startDate, endDate), 0);
  return Math.max(0, balance - committed);
}
