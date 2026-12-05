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

export type PeriodMode = 'bulan' | '7-hari' | '30-hari' | 'tahun' | 'kustom';
export type PeriodGranularity = 'hari' | 'minggu' | 'bulan';

export interface PeriodAnchor {
  month?: string;
  year?: number | string;
  from?: string;
  to?: string;
}

export interface PeriodRange {
  mode: PeriodMode;
  from: string;
  to: string;
  label: string;
  granularity: PeriodGranularity;
}

export interface PeriodReport extends MonthReport {
  from: string;
  to: string;
  dayCount: number;
}

export interface PeriodBucket {
  key: string;
  label: string;
  from: string;
  to: string;
  income: number;
  expense: number;
}

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;
const PERIOD_DAY_MS = 86_400_000;
export const MAX_CUSTOM_DAYS = 366;

function isoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIsoDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new TypeError(`Tanggal tidak valid: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new TypeError(`Tanggal tidak valid: ${value}`);
  }
  return date;
}

function dateValue(date: Date): string {
  return isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function addDays(value: string, delta: number): string {
  const date = parseIsoDate(value);
  date.setUTCDate(date.getUTCDate() + delta);
  return dateValue(date);
}

function inclusiveDays(from: string, to: string): number {
  return Math.floor((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / PERIOD_DAY_MS) + 1;
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthStart(month: string): string {
  return `${month}-01`;
}

function monthEnd(month: string): string {
  const year = Number(month.slice(0, 4));
  const value = Number(month.slice(5, 7));
  return isoDate(year, value, lastDayOfMonth(year, value));
}

function granularityFor(from: string, to: string): PeriodGranularity {
  const count = inclusiveDays(from, to);
  if (count <= 31) return 'hari';
  if (count <= 92) return 'minggu';
  return 'bulan';
}

function shortDate(value: string): string {
  const date = parseIsoDate(value);
  return `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`;
}

function fullDate(value: string): string {
  const date = parseIsoDate(value);
  return `${date.getUTCDate()} ${MONTHS_ID[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function resolvePeriod(mode: PeriodMode, anchor: PeriodAnchor, today: string): PeriodRange {
  parseIsoDate(today);
  const todayMonth = today.slice(0, 7);
  const todayYear = Number(today.slice(0, 4));

  if (mode === 'bulan') {
    const requested = /^\d{4}-\d{2}$/.test(anchor.month ?? '') ? anchor.month as string : todayMonth;
    const month = requested > todayMonth ? todayMonth : requested;
    const year = Number(month.slice(0, 4));
    const value = Number(month.slice(5, 7));
    const from = monthStart(month);
    const to = month === todayMonth ? today : isoDate(year, value, lastDayOfMonth(year, value));
    return {
      mode,
      from,
      to,
      label: `${MONTHS_ID[value - 1]} ${year}`,
      granularity: granularityFor(from, to),
    };
  }

  if (mode === '7-hari' || mode === '30-hari') {
    const days = mode === '7-hari' ? 7 : 30;
    const from = addDays(today, -(days - 1));
    return {
      mode,
      from,
      to: today,
      label: `${days} hari terakhir`,
      granularity: granularityFor(from, today),
    };
  }

  if (mode === 'tahun') {
    const requested = Number(anchor.year);
    const year = Number.isInteger(requested) && requested >= 1900 ? requested : todayYear;
    const clamped = Math.min(year, todayYear);
    const from = isoDate(clamped, 1, 1);
    const to = clamped === todayYear ? today : isoDate(clamped, 12, 31);
    return {
      mode,
      from,
      to,
      label: `Tahun ${clamped}`,
      granularity: granularityFor(from, to),
    };
  }

  const from = anchor.from ?? '';
  const to = anchor.to ?? '';
  parseIsoDate(from);
  parseIsoDate(to);
  if (from > to) throw new RangeError('Tanggal mulai tidak boleh setelah tanggal selesai.');
  if (to > today) throw new RangeError('Tanggal selesai tidak boleh setelah hari ini.');
  const count = inclusiveDays(from, to);
  if (count > MAX_CUSTOM_DAYS) throw new RangeError(`Rentang maksimal ${MAX_CUSTOM_DAYS} hari.`);
  return {
    mode,
    from,
    to,
    label: from === to ? fullDate(from) : `${shortDate(from)} - ${fullDate(to)}`,
    granularity: granularityFor(from, to),
  };
}

export function monthsInRange(from: string, to: string): string[] {
  parseIsoDate(from);
  parseIsoDate(to);
  if (from > to) return [];
  const months: string[] = [];
  let cursor = from.slice(0, 7);
  const end = to.slice(0, 7);
  while (cursor <= end) {
    months.push(cursor);
    const year = Number(cursor.slice(0, 4));
    const month = Number(cursor.slice(5, 7));
    const next = new Date(Date.UTC(year, month, 1));
    cursor = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  return months;
}

function isIncludedInRange(item: HistoryItem, from: string, to: string): boolean {
  if (item.deletedAt != null) return false;
  if (item.isOpeningBalance === true || isOpeningBalanceCategory(item.categoryId)) return false;
  if (!Number.isFinite(item.amount) || item.amount <= 0) return false;
  return item.date >= from && item.date <= to;
}

function bucketLabel(kind: PeriodGranularity, start: string): string {
  const date = parseIsoDate(start);
  if (kind === 'bulan') return `${MONTHS_SHORT[date.getUTCMonth()]} ${String(date.getUTCFullYear()).slice(2)}`;
  if (kind === 'minggu') return shortDate(start);
  return shortDate(start);
}

export function bucketize(
  items: readonly HistoryItem[],
  from: string,
  to: string,
  granularity: PeriodGranularity,
): PeriodBucket[] {
  parseIsoDate(from);
  parseIsoDate(to);
  if (from > to) return [];

  const buckets: PeriodBucket[] = [];
  if (granularity === 'hari') {
    for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) {
      buckets.push({ key: cursor, label: bucketLabel('hari', cursor), from: cursor, to: cursor, income: 0, expense: 0 });
    }
  } else if (granularity === 'minggu') {
    const startDate = parseIsoDate(from);
    const offset = (startDate.getUTCDay() + 6) % 7;
    let cursor = addDays(from, -offset);
    while (cursor <= to) {
      const end = addDays(cursor, 6);
      const bucketFrom = cursor < from ? from : cursor;
      const bucketTo = end > to ? to : end;
      buckets.push({
        key: cursor,
        label: bucketLabel('minggu', bucketFrom),
        from: bucketFrom,
        to: bucketTo,
        income: 0,
        expense: 0,
      });
      cursor = addDays(cursor, 7);
    }
  } else {
    for (const month of monthsInRange(from, to)) {
      const start = monthStart(month);
      const end = monthEnd(month);
      buckets.push({
        key: month,
        label: bucketLabel('bulan', start),
        from: start < from ? from : start,
        to: end > to ? to : end,
        income: 0,
        expense: 0,
      });
    }
  }

  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  for (const item of items) {
    if (!isIncludedInRange(item, from, to)) continue;
    const bucket = granularity === 'bulan'
      ? byKey.get(item.date.slice(0, 7))
      : buckets.find((candidate) => item.date >= candidate.from && item.date <= candidate.to);
    if (!bucket) continue;
    if (item.type === 'income') bucket.income += item.amount;
    else if (item.type === 'expense') bucket.expense += item.amount;
  }

  return buckets;
}

export function buildPeriodReport(
  items: readonly HistoryItem[],
  from: string,
  to: string,
  truncated: boolean,
): PeriodReport {
  parseIsoDate(from);
  parseIsoDate(to);
  if (from > to) throw new RangeError('Tanggal mulai tidak boleh setelah tanggal selesai.');
  const dayCount = inclusiveDays(from, to);
  let income = 0;
  let expense = 0;
  let transferCount = 0;
  let transferTotal = 0;
  let biggestExpense: HistoryItem | null = null;
  const categoryTotals = new Map<string, number>();
  const dailyExpense = Array.from({ length: dayCount }, () => 0);

  for (const item of items) {
    if (!isIncludedInRange(item, from, to)) continue;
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
    const index = Math.floor((parseIsoDate(item.date).getTime() - parseIsoDate(from).getTime()) / PERIOD_DAY_MS);
    if (index >= 0 && index < dailyExpense.length) dailyExpense[index] += item.amount;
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

  return {
    monthKey: from.slice(0, 7),
    from,
    to,
    dayCount,
    income,
    expense,
    net: income - expense,
    savingsRate: income > 0 ? (income - expense) / income : null,
    byCategory,
    dailyExpense,
    averageDaily: Math.round(expense / Math.max(1, dayCount)),
    biggestExpense,
    transferCount,
    transferTotal,
    complete: !truncated,
  };
}
