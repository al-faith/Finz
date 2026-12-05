export function localDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function monthKey(date: Date | string = new Date()): string {
  return (typeof date === 'string' ? date : localDateString(date)).slice(0, 7);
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
