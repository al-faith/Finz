import test from 'node:test';
import assert from 'node:assert/strict';

import { getGreeting, getInitials } from '../src/design/format.ts';

function atHour(hour: number): Date {
  return new Date(2026, 10, 29, hour, 0, 0);
}

test('Sapaan mengikuti jam, bukan teks tetap', () => {
  assert.equal(getGreeting(atHour(5)), 'Selamat pagi');
  assert.equal(getGreeting(atHour(10)), 'Selamat pagi');
  assert.equal(getGreeting(atHour(11)), 'Selamat siang');
  assert.equal(getGreeting(atHour(14)), 'Selamat siang');
  assert.equal(getGreeting(atHour(15)), 'Selamat sore');
  assert.equal(getGreeting(atHour(18)), 'Selamat sore');
  assert.equal(getGreeting(atHour(19)), 'Selamat malam');
  assert.equal(getGreeting(atHour(3)), 'Selamat malam');
});

test('Inisial avatar memakai nama netral', () => {
  assert.equal(getInitials('Sahabat'), 'SA');
  assert.equal(getInitials('Sahabat Finz'), 'SF');
});
