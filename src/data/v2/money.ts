import { localDateString } from '../../design/dates.ts';
import { isOpeningBalanceCategory } from './defaults.ts';
import type { Budget, Goal, Transaction, TransactionType, Wallet } from './models.ts';

export interface PeriodSummary {
  income: number;
  expense: number;
  transferIn: number;
  transferOut: number;
  savingsRate: number;
}

export interface PeriodSummaryResult {
  income: number;
  expense: number;
  cashFlow: number;
  savingsRate: number;
  averageDailyExpense: number;
  complete: boolean;
}

export interface PeriodTransaction {
  type: TransactionType;
  amount: number;
  date: string;
  categoryId?: string | null;
  isOpeningBalance?: boolean;
  deletedAt?: string | null;
}

export function isOpeningBalanceTransaction(
  transaction: Pick<PeriodTransaction, 'categoryId' | 'isOpeningBalance'>,
): boolean {
  return transaction.isOpeningBalance === true || isOpeningBalanceCategory(transaction.categoryId);
}

export function isCashflowTransaction(
  transaction: Pick<PeriodTransaction, 'categoryId' | 'isOpeningBalance'>,
): boolean {
  return !isOpeningBalanceTransaction(transaction);
}

export interface WalletDelta {
  walletId: string;
  delta: number;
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

function rawTransactionDeltas(transaction: Transaction): WalletDelta[] {
  if (transaction.type === 'income') {
    return [{ walletId: transaction.walletId, delta: transaction.amount }];
  }
  if (transaction.type === 'expense') {
    return [{ walletId: transaction.walletId, delta: -transaction.amount }];
  }
  if (transaction.type === 'transfer') {
    const deltas: WalletDelta[] = [{ walletId: transaction.walletId, delta: -transaction.amount }];
    if (transaction.toWalletId) {
      deltas.push({ walletId: transaction.toWalletId, delta: transaction.amount });
    }
    return deltas;
  }
  return [];
}

function combineDeltas(deltas: readonly WalletDelta[]): WalletDelta[] {
  const totals = new Map<string, number>();
  for (const item of deltas) {
    totals.set(item.walletId, (totals.get(item.walletId) ?? 0) + item.delta);
  }
  return [...totals.entries()]
    .filter(([, delta]) => delta !== 0)
    .map(([walletId, delta]) => ({ walletId, delta }));
}

function invertDeltas(deltas: readonly WalletDelta[]): WalletDelta[] {
  return deltas.map((item) => ({ walletId: item.walletId, delta: -item.delta }));
}

export function transactionDeltas(transaction: Transaction): WalletDelta[] {
  if (transaction.deletedAt != null) return [];
  return rawTransactionDeltas(transaction);
}

export function walletDelta(transaction: Transaction, walletId: string): number {
  return transactionDeltas(transaction)
    .filter((item) => item.walletId === walletId)
    .reduce((total, item) => total + item.delta, 0);
}

export function editDeltas(previous: Transaction, next: Transaction): WalletDelta[] {
  return combineDeltas([
    ...(previous.deletedAt == null ? invertDeltas(rawTransactionDeltas(previous)) : []),
    ...(next.deletedAt == null ? rawTransactionDeltas(next) : []),
  ]);
}

export function deleteDeltas(transaction: Transaction): WalletDelta[] {
  if (transaction.deletedAt != null) return [];
  return invertDeltas(rawTransactionDeltas(transaction));
}

export function restoreDeltas(transaction: Transaction): WalletDelta[] {
  if (transaction.deletedAt == null) return [];
  return rawTransactionDeltas(transaction);
}

export function recomputeBalance(wallet: Wallet, transactions: readonly Transaction[]): number {
  return transactions.reduce((total, transaction) => total + walletDelta(transaction, wallet.id), 0);
}

export function availableBalance(wallets: readonly Wallet[]): number {
  return wallets.reduce((total, wallet) => {
    if (wallet.type === 'savings') return total;
    if (wallet.deletedAt != null || wallet.archived) return total;
    return total + wallet.balance;
  }, 0);
}

export function savedBalance(wallets: readonly Wallet[]): number {
  return wallets.reduce((total, wallet) => {
    if (wallet.type !== 'savings' || wallet.deletedAt != null) return total;
    return total + wallet.balance;
  }, 0);
}

export function goalCollected(goal: Goal, wallets: readonly Wallet[]): number {
  return wallets.reduce((total, wallet) => {
    if (wallet.type !== 'savings' || wallet.deletedAt != null || wallet.goalId !== goal.id) return total;
    return total + wallet.balance;
  }, 0);
}

export function canCloseGoal(goal: Goal, wallets: readonly Wallet[]): boolean {
  return wallets
    .filter((wallet) => wallet.type === 'savings' && wallet.deletedAt == null && wallet.goalId === goal.id)
    .every((wallet) => wallet.balance === 0);
}

export function canArchiveSavingsWallet(wallet: Wallet): boolean {
  return wallet.type !== 'savings' || wallet.deletedAt != null || wallet.balance === 0;
}

export function summarizePeriod(transactions: readonly PeriodTransaction[], startDate: string, endDate: string): PeriodSummary {
  let income = 0;
  let expense = 0;
  let transferIn = 0;
  let transferOut = 0;

  for (const transaction of transactions) {
    if (transaction.deletedAt != null) continue;
    if (isOpeningBalanceTransaction(transaction)) continue;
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

export function periodSummary(
  transactions: readonly PeriodTransaction[],
  truncated: boolean,
  today = localDateString(),
): PeriodSummaryResult {
  const { startDate, endDate } = monthBounds(today);
  const summary = summarizePeriod(transactions, startDate, endDate);
  return {
    income: summary.income,
    expense: summary.expense,
    cashFlow: summary.income - summary.expense,
    savingsRate: summary.savingsRate,
    averageDailyExpense: Math.round(summary.expense / elapsedDaysInMonth(today)),
    complete: !truncated,
  };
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
    if (transaction.deletedAt != null) return total;
    if (isOpeningBalanceCategory(transaction.categoryId)) return total;
    if (transaction.type !== 'expense') return total;
    if (transaction.categoryId !== budget.categoryId) return total;
    if (transaction.date < startDate || transaction.date > endDate) return total;
    return total + transaction.amount;
  }, 0);
  return Math.max(0, budget.monthlyLimit - spent);
}

export function safeSpendable(
  balance: number,
  budgets: readonly Budget[],
  transactions: readonly Transaction[],
  startDate: string,
  endDate: string,
): number {
  const committed = budgets.reduce((total, budget) => total + remainingBudget(budget, transactions, startDate, endDate), 0);
  return Math.max(0, balance - committed);
}

export const safeSpendableAmount = safeSpendable;
