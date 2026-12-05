export function localDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function monthKey(date: Date | string = new Date()): string {
  return (typeof date === 'string' ? date : localDateString(date)).slice(0, 7);
}

export function shiftDate(value: string, delta: number): string {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export interface CalendarDay {
  date: string;
  day: number;
  inMonth: boolean;
}

export const ID_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;

export const ID_WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

export function calendarGrid(year: number, month: number): CalendarDay[][] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + week * 7 + index);
      const dateValue = localDateString(date);
      return {
        date: dateValue,
        day: date.getDate(),
        inMonth: date.getMonth() === month,
      };
    }),
  );
}

export function previousMonth(year: number, month: number): { year: number; month: number } {
  const date = new Date(year, month - 1, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

export function nextMonth(year: number, month: number): { year: number; month: number } {
  const date = new Date(year, month + 1, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

function parseMonthKey(monthKey: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) throw new TypeError(`Bulan tidak valid: ${monthKey}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new TypeError(`Bulan tidak valid: ${monthKey}`);
  return { year, month };
}

export function shiftMonth(monthKey: string, delta: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${ID_MONTHS[month - 1]} ${year}`;
}

export function lastMonths(monthKey: string, count: number): string[] {
  const total = Math.max(0, Math.trunc(count));
  return Array.from({ length: total }, (_, index) => shiftMonth(monthKey, index - total + 1));
}
