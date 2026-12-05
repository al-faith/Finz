import test from 'node:test';
import assert from 'node:assert/strict';

import { lastMonths, monthKey } from '../src/design/dates.ts';
import { DEMO_MONTHS, DEMO_SNAPSHOT, DEMO_TODAY } from '../src/data/demo-data.ts';
import { InMemoryFinanceRepository } from '../src/data/in-memory-repository.ts';

test('repository demo menyediakan enam bulan riwayat yang deterministik', async () => {
  const repository = new InMemoryFinanceRepository(DEMO_SNAPSHOT);
  const months = lastMonths(monthKey(DEMO_TODAY), 6);

  assert.deepEqual(Object.keys(DEMO_MONTHS).sort(), [...months].sort());
  for (const month of months) {
    const first = await repository.loadMonth(month);
    const second = await repository.loadMonth(month);
    assert.ok(first.items.length > 0, `bulan ${month} kosong`);
    assert.equal(first.truncated, false);
    assert.deepEqual(second, first);
    assert.ok(first.items.every((item) => item.date.slice(0, 7) === month));
  }
});

test('bulan berjalan memakai snapshot bersama', async () => {
  const repository = new InMemoryFinanceRepository(DEMO_SNAPSHOT);
  const result = await repository.loadMonth(monthKey(DEMO_TODAY));

  assert.deepEqual(result.items, DEMO_SNAPSHOT.transactions);
  assert.equal(result.truncated, false);
});

test('bulan di luar riwayat demo mengembalikan daftar kosong', async () => {
  const repository = new InMemoryFinanceRepository(DEMO_SNAPSHOT);
  const result = await repository.loadMonth('2025-01');

  assert.deepEqual(result, { items: [], truncated: false });
});
