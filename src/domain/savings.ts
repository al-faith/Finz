import { shiftDate } from '../design/dates.ts';

export type SavingsStatus = 'Di jalur' | 'Agak terlambat' | 'Terlambat' | 'tanpa-proyeksi';

export const HABIT_WINDOW_DAYS = 90;

export interface HabitTransaction {
  type: string;
  amount: number;
  date: string;
  walletId: string;
  toWalletId?: string | null;
  deletedAt?: string | null;
}

export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  collected: number;
  deadline: string;
  monthlyHabit: number;
  pocketWalletId?: string;
  status?: 'active' | 'completed' | 'paused' | 'cancelled';
  createdAt?: string;
}

export interface SavingsGoalMetrics {
  remaining: number;
  monthsRemaining: number;
  suggestedMonthly: number;
  projectedMonths: number | null;
  projectedDate: string | null;
  lateMonths: number;
  progress: number;
  status: SavingsStatus;
}

interface DateParts {
  year: number;
  month: number;
  day: number;
}

export const LATE_TOLERANCE_MONTHS = 2;

function parseDate(value: string): DateParts {
  const [year, month, day] = value.split('-').map(Number);
  return { year, month, day };
}

function monthIndex(date: DateParts): number {
  return date.year * 12 + date.month - 1;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addMonths(value: string, months: number): string {
  const date = parseDate(value);
  const total = monthIndex(date) + months;
  const year = Math.floor(total / 12);
  const month = total % 12 + 1;
  const day = Math.min(date.day, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function roundUpToThousand(value: number): number {
  return Math.ceil(value / 1000) * 1000;
}

export function deriveMonthlyHabit(
  transactions: readonly HabitTransaction[],
  pocketWalletId: string,
  today: string,
): number {
  if (!pocketWalletId) return 0;
  const windowStart = shiftDate(today, -(HABIT_WINDOW_DAYS - 1));
  let net = 0;

  for (const transaction of transactions) {
    if (transaction.deletedAt != null) continue;
    if (transaction.type !== 'transfer') continue;
    if (transaction.date < windowStart || transaction.date > today) continue;
    if (transaction.toWalletId === pocketWalletId) net += transaction.amount;
    if (transaction.walletId === pocketWalletId) net -= transaction.amount;
  }

  return Math.max(0, Math.round(net / 3));
}

export function suggestedMonthly(
  remaining: number,
  today: string,
  deadline: string | null | undefined,
): number {
  if (!deadline || remaining <= 0) return 0;
  const monthsRemaining = Math.max(
    1,
    monthIndex(parseDate(deadline)) - monthIndex(parseDate(today)),
  );
  return roundUpToThousand(remaining / monthsRemaining);
}

export interface GoalInput {
  name: string;
  targetAmount: number;
  deadline: string | null;
}

export function validateGoalInput(input: GoalInput, today: string): string | null {
  const name = input.name.trim();
  if (name.length < 1) return 'Nama target wajib diisi.';
  if (name.length > 80) return 'Nama target maksimal 80 karakter.';
  if (!Number.isSafeInteger(input.targetAmount) || input.targetAmount < 1) {
    return 'Target harus bilangan bulat lebih dari nol.';
  }
  if (input.deadline != null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.deadline)) return 'Tenggat tidak valid.';
    if (input.deadline < today) return 'Tenggat tidak boleh sebelum hari ini.';
  }
  return null;
}

export type GoalTransferDirection = 'deposit' | 'withdraw';

export function validateTransferToGoal(input: {
  amount: number;
  balance: number;
  direction: GoalTransferDirection;
}): string | null {
  if (!Number.isSafeInteger(input.amount) || input.amount < 1) {
    return 'Nominal harus bilangan bulat lebih dari nol.';
  }
  if (input.direction === 'withdraw' && input.amount > input.balance) {
    return 'Nominal tarik melebihi saldo tabungan.';
  }
  return null;
}

export function calculateSavingsGoal(goal: SavingsGoal, today: string): SavingsGoalMetrics {
  const remaining = Math.max(0, goal.target - goal.collected);
  const monthsRemaining = goal.deadline
    ? Math.max(1, monthIndex(parseDate(goal.deadline)) - monthIndex(parseDate(today)))
    : 0;
  const suggestedAmount = suggestedMonthly(remaining, today, goal.deadline);

  if (goal.monthlyHabit <= 0) {
    return {
      remaining,
      monthsRemaining,
      suggestedMonthly: suggestedAmount,
      projectedMonths: null,
      projectedDate: null,
      lateMonths: 0,
      progress: goal.target > 0 ? Math.min(100, Math.round((goal.collected / goal.target) * 100)) : 0,
      status: 'tanpa-proyeksi',
    };
  }

  const projectedMonths = Math.ceil(remaining / goal.monthlyHabit);
  const projectedDate = addMonths(today, projectedMonths);
  const lateMonths = goal.deadline ? Math.max(0, projectedMonths - monthsRemaining) : 0;

  let status: SavingsStatus = 'Di jalur';
  if (goal.deadline && lateMonths > 0 && lateMonths <= LATE_TOLERANCE_MONTHS) {
    status = 'Agak terlambat';
  } else if (goal.deadline && lateMonths > LATE_TOLERANCE_MONTHS) {
    status = 'Terlambat';
  }

  return {
    remaining,
    monthsRemaining,
    suggestedMonthly: suggestedAmount,
    projectedMonths,
    projectedDate,
    lateMonths,
    progress: goal.target > 0 ? Math.min(100, Math.round((goal.collected / goal.target) * 100)) : 0,
    status,
  };
}

export function totalDepositsToPockets(
  transactions: readonly HabitTransaction[],
  pocketWalletIds: ReadonlySet<string>,
  from: string,
  to: string,
): number {
  let total = 0;
  for (const transaction of transactions) {
    if (transaction.deletedAt != null) continue;
    if (transaction.type !== 'transfer') continue;
    if (!transaction.toWalletId) continue;
    if (!pocketWalletIds.has(transaction.toWalletId)) continue;
    if (transaction.date < from || transaction.date > to) continue;
    total += transaction.amount;
  }
  return total;
}

export function summarizeSavings(goals: SavingsGoal[], today: string) {
  const rows = goals.map((goal) => ({
    goal,
    metrics: calculateSavingsGoal(goal, today),
  }));
  const totalCollected = goals.reduce((total, goal) => total + goal.collected, 0);
  const totalTarget = goals.reduce((total, goal) => total + goal.target, 0);

  return {
    rows,
    totalCollected,
    totalTarget,
    activeCount: goals.length,
    progress: totalTarget > 0 ? Math.round((totalCollected / totalTarget) * 100) : 0,
    suggestedTotal: rows.reduce((total, row) => total + row.metrics.suggestedMonthly, 0),
  };
}
