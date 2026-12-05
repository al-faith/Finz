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

test('loadRange menggabungkan bulan, menyaring inklusif, dan meneruskan truncated', async () => {
  const repository = new InMemoryFinanceRepository(DEMO_SNAPSHOT);
  const october = await repository.loadMonth('2026-10');
  const november = await repository.loadMonth('2026-11');
  const range = await repository.loadRange('2026-10-25', '2026-11-05');
  const expected = [...october.items, ...november.items]
    .filter((item) => item.date >= '2026-10-25' && item.date <= '2026-11-05')
    .map((item) => item.id)
    .sort();

  assert.deepEqual(range.items.map((item) => item.id).sort(), expected);
  assert.ok(range.items.every((item) => item.date >= '2026-10-25' && item.date <= '2026-11-05'));
  assert.equal(range.truncated, false);
});

test('loadRange melintasi tahun dan rentang satu hari', async () => {
  const snapshot = {
    ...DEMO_SNAPSHOT,
    today: '2026-01-15',
    transactions: [
      { ...DEMO_SNAPSHOT.transactions[0], id: 'jan-1', date: '2026-01-15' },
    ],
  };
  const months = {
    '2025-12': {
      items: [
        { ...DEMO_SNAPSHOT.transactions[0], id: 'dec-31', date: '2025-12-31' },
        { ...DEMO_SNAPSHOT.transactions[0], id: 'dec-30', date: '2025-12-30' },
      ],
      truncated: false,
    },
    '2026-01': { items: snapshot.transactions, truncated: false },
  };
  const repository = new InMemoryFinanceRepository(snapshot, months);

  const acrossYear = await repository.loadRange('2025-12-30', '2026-01-01');
  assert.deepEqual(acrossYear.items.map((item) => item.id), ['dec-31', 'dec-30']);

  const oneDay = await repository.loadRange('2025-12-31', '2025-12-31');
  assert.deepEqual(oneDay.items.map((item) => item.id), ['dec-31']);
  assert.equal(oneDay.truncated, false);
});

test('loadRange menandai truncated bila salah satu bulan terpotong', async () => {
  const snapshot = {
    ...DEMO_SNAPSHOT,
    today: '2026-01-15',
    transactions: [],
  };
  const repository = new InMemoryFinanceRepository(snapshot, {
    '2025-12': {
      items: [{ ...DEMO_SNAPSHOT.transactions[0], id: 'dec', date: '2025-12-31' }],
      truncated: true,
    },
    '2026-01': { items: [], truncated: false },
  });
  const range = await repository.loadRange('2025-12-31', '2026-01-01');
  assert.equal(range.items.length, 1);
  assert.equal(range.truncated, true);
});
