import { isOpeningBalanceCategory } from '../data/v2/defaults.ts';

export type HistoryTransactionType = 'income' | 'expense' | 'transfer';

export interface HistoryItem {
  id: string;
  type: HistoryTransactionType;
  amount: number;
  date: string;
  categoryId?: string | null;
  categoryName?: string | null;
  description?: string | null;
  isOpeningBalance?: boolean;
  deletedAt?: string | null;
}

export interface CategorySlice {
  name: string;
  amount: number;
  percent: number;
}

export interface MonthReport {
  monthKey: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number | null;
  byCategory: CategorySlice[];
  dailyExpense: number[];
  averageDaily: number;
  biggestExpense: HistoryItem | null;
  transferCount: number;
  transferTotal: number;
  complete: boolean;
}

export interface MonthComparison {
  expense: number | null;
  income: number | null;
}

export type ThriftStatus = 'hemat' | 'seimbang' | 'boros' | 'belum-cukup-data';

// Ambang hemat: menyisihkan minimal 20% dari pemasukan bulan itu.
export const THRIFT_HEMAT_RATE = 0.2;

const UNKNOWN_CATEGORY = 'Tanpa kategori';
const OTHER_CATEGORY = 'Lainnya';

function daysInMonth(monthKey: string): number {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function percentOf(amount: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((amount / total) * 1000) / 10;
}

function changePercent(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous <= 0) return null;
  if (!Number.isFinite(current)) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function isIncluded(item: HistoryItem, monthKey: string): boolean {
  if (item.deletedAt != null) return false;
  if (item.isOpeningBalance === true || isOpeningBalanceCategory(item.categoryId)) return false;
  if (!Number.isFinite(item.amount) || item.amount <= 0) return false;
  return item.date.slice(0, 7) === monthKey;
}

export function buildMonthReport(
  items: readonly HistoryItem[],
  truncated: boolean,
  monthKey: string,
  today: string,
): MonthReport {
  let income = 0;
  let expense = 0;
  let transferCount = 0;
  let transferTotal = 0;
  let biggestExpense: HistoryItem | null = null;
  const categoryTotals = new Map<string, number>();
  const dailyExpense = Array.from({ length: daysInMonth(monthKey) }, () => 0);

  for (const item of items) {
    if (!isIncluded(item, monthKey)) continue;

    if (item.type === 'income') {
      income += item.amount;
      continue;
    }

    if (item.type === 'transfer') {
      transferCount += 1;
      transferTotal += item.amount;
      continue;
    }

    if (item.type !== 'expense') continue;
    expense += item.amount;
    if (biggestExpense == null || item.amount > biggestExpense.amount) biggestExpense = item;
    const day = Number(item.date.slice(8, 10));
    if (day >= 1 && day <= dailyExpense.length) dailyExpense[day - 1] += item.amount;
    const name = item.categoryName?.trim() || UNKNOWN_CATEGORY;
    categoryTotals.set(name, (categoryTotals.get(name) ?? 0) + item.amount);
  }

  const sortedCategories = [...categoryTotals.entries()]
    .map(([name, amount]) => ({ name, amount, percent: percentOf(amount, expense) }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'id'));

  const byCategory = sortedCategories.slice(0, 5);
  if (sortedCategories.length > 5) {
    const rest = sortedCategories.slice(5);
    const amount = rest.reduce((total, item) => total + item.amount, 0);
    byCategory.push({ name: OTHER_CATEGORY, amount, percent: percentOf(amount, expense) });
  }

  const isCurrentMonth = today.slice(0, 7) === monthKey;
  const activeDays = isCurrentMonth
    ? Math.max(1, Math.min(daysInMonth(monthKey), Number(today.slice(8, 10)) || 1))
    : daysInMonth(monthKey);

  return {
    monthKey,
    income,
    expense,
    net: income - expense,
    savingsRate: income > 0 ? (income - expense) / income : null,
    byCategory,
    dailyExpense,
    averageDaily: Math.round(expense / activeDays),
    biggestExpense,
    transferCount,
    transferTotal,
    complete: !truncated,
  };
}

export function compareMonths(
  current: Pick<MonthReport, 'income' | 'expense'>,
  previous: Pick<MonthReport, 'income' | 'expense'>,
): MonthComparison {
  return {
    expense: changePercent(current.expense, previous.expense),
    income: changePercent(current.income, previous.income),
  };
}

export function thriftStatus(report: Pick<MonthReport, 'income' | 'savingsRate'>): ThriftStatus {
  if (report.income <= 0 || report.savingsRate == null) return 'belum-cukup-data';
  if (report.savingsRate >= THRIFT_HEMAT_RATE) return 'hemat';
  if (report.savingsRate >= 0) return 'seimbang';
  return 'boros';
}

export function barScale(values: readonly number[], height: number): number[] {
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 0;
  const safeValues = values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const max = Math.max(0, ...safeValues);
  if (safeHeight === 0 || max === 0) return safeValues.map(() => 0);
  return safeValues.map((value) => (value / max) * safeHeight);
}
