import test from 'node:test';
import assert from 'node:assert/strict';

import { createFinanceRepository } from '../src/data/create-repository.ts';
import { InMemoryFinanceRepository } from '../src/data/in-memory-repository.ts';

test('tanpa konfigurasi Firebase, pabrik memakai repository demo', async () => {
  const repository = await createFinanceRepository({});
  assert.equal(repository.mode, 'demo');
  assert.ok(repository instanceof InMemoryFinanceRepository);
  const snapshot = await repository.loadSnapshot();
  assert.ok(snapshot.wallets.length > 0);
  assert.ok(snapshot.transactions.length > 0);
});

test('konfigurasi Firebase tidak lengkap tetap memakai repository demo', async () => {
  const repository = await createFinanceRepository({
    VITE_FIREBASE_API_KEY: 'api-key',
    VITE_FIREBASE_PROJECT_ID: 'project',
  });
  assert.equal(repository.mode, 'demo');
  assert.ok(repository instanceof InMemoryFinanceRepository);
});
