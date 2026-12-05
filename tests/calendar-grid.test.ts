import test from 'node:test';
import assert from 'node:assert/strict';

import { calendarGrid } from '../src/design/dates.ts';

function monthDays(year: number, month: number) {
  return calendarGrid(year, month).flat().filter((day) => day.inMonth);
}

test('calendarGrid selalu 6 minggu x 7 hari dan mulai Senin', () => {
  const weeks = calendarGrid(2026, 2);
  assert.equal(weeks.length, 6);
  assert.ok(weeks.every((week) => week.length === 7));
  assert.equal(weeks[0][0].date, '2026-02-23');
  assert.equal(weeks[0][6].date, '2026-03-01');
});

test('calendarGrid Februari kabisat 2024 berisi 29 hari', () => {
  const days = monthDays(2024, 1);
  assert.equal(days.length, 29);
  assert.equal(days.at(-1)?.date, '2024-02-29');
});

test('calendarGrid Februari 2025 berisi 28 hari', () => {
  assert.equal(monthDays(2025, 1).length, 28);
});

test('calendarGrid menangani bulan 30 dan 31 hari', () => {
  assert.equal(monthDays(2026, 3).length, 30);
  assert.equal(monthDays(2026, 4).length, 31);
  assert.equal(monthDays(2026, 1).length, 28);
});
