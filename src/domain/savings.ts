export type SavingsStatus = 'Di jalur' | 'Agak terlambat' | 'Terlambat' | 'tanpa-proyeksi';

export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  collected: number;
  deadline: string;
  monthlyHabit: number;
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

export function calculateSavingsGoal(goal: SavingsGoal, today: string): SavingsGoalMetrics {
  const remaining = Math.max(0, goal.target - goal.collected);
  const monthsRemaining = goal.deadline
    ? Math.max(1, monthIndex(parseDate(goal.deadline)) - monthIndex(parseDate(today)))
    : 0;
  const suggestedMonthly = remaining === 0 || monthsRemaining === 0
    ? 0
    : roundUpToThousand(remaining / monthsRemaining);

  if (goal.monthlyHabit <= 0) {
    return {
      remaining,
      monthsRemaining,
      suggestedMonthly,
      projectedMonths: null,
      projectedDate: null,
      lateMonths: 0,
      progress: goal.target > 0 ? Math.min(100, Math.round((goal.collected / goal.target) * 100)) : 0,
      status: 'tanpa-proyeksi',
    };
  }

  const projectedMonths = Math.ceil(remaining / goal.monthlyHabit);
  const projectedDate = addMonths(today, projectedMonths);
  const lateMonths = Math.max(0, projectedMonths - monthsRemaining);

  let status: SavingsStatus = 'Di jalur';
  if (lateMonths > 0 && lateMonths <= LATE_TOLERANCE_MONTHS) {
    status = 'Agak terlambat';
  } else if (lateMonths > LATE_TOLERANCE_MONTHS) {
    status = 'Terlambat';
  }

  return {
    remaining,
    monthsRemaining,
    suggestedMonthly,
    projectedMonths,
    projectedDate,
    lateMonths,
    progress: goal.target > 0 ? Math.min(100, Math.round((goal.collected / goal.target) * 100)) : 0,
    status,
  };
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
  };
}
