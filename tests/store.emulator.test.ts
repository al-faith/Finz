import test, { after, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, setDoc, updateDoc, writeBatch, type Firestore, type Query, type QuerySnapshot, type Unsubscribe } from 'firebase/firestore';

import { CloudRepository, type CloudSubscribe, type CloudVisibilitySource } from '../src/data/cloud-repository.ts';
import type { FinanceState, WipeProgress } from '../src/data/repository.ts';
import { createFirestoreFinzDataStore, GoalHasBalanceError } from '../src/data/v2/firestore-store.ts';
import { goalCollected, monthBounds, periodSummary } from '../src/data/v2/money.ts';
import type { NewGoal, NewTransaction, Wallet } from '../src/data/v2/models.ts';
import { seedDemoData } from '../src/data/v2/seed.ts';

const ALICE = 'alice';
const BOB = 'bob';

let testEnv: RulesTestEnvironment;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'finz-store-test',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

function storeFor(uid = ALICE) {
  return createFirestoreFinzDataStore(testEnv.authenticatedContext(uid).firestore());
}

const WALLET_FIXTURES = [
  { id: 'wallet_cash', name: 'Dompet tunai', type: 'cash', color: '#8a6a9a', icon: 'wallet', sortOrder: 0 },
  { id: 'wallet_bank', name: 'Rekening bank', type: 'bank', color: '#2f6f78', icon: 'bank', sortOrder: 1 },
  { id: 'wallet_ewallet', name: 'E-wallet', type: 'ewallet', color: '#b08a5a', icon: 'phone', sortOrder: 2 },
] as const;

async function seedWalletFixtures(userId: string, timestamp = new Date().toISOString()): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    for (const fixture of WALLET_FIXTURES) {
      await setDoc(doc(database, 'users', userId, 'wallets', fixture.id), {
        name: fixture.name,
        type: fixture.type,
        balance: 0,
        currency: 'IDR',
        color: fixture.color,
        icon: fixture.icon,
        archived: false,
        sortOrder: fixture.sortOrder,
        goalId: null,
        deletedAt: null,
        version: 1,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
  });
}

async function bootstrapWithWallets(store: ReturnType<typeof storeFor>, uid = ALICE, displayName = 'Alice') {
  const result = await store.ensureBootstrap(uid, displayName);
  await seedWalletFixtures(uid);
  return result;
}

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + days);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function seedTransactionDocuments(
  userId: string,
  count: number,
  date: string,
  startIndex = 0,
): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    for (let offset = 0; offset < count; offset += 400) {
      const size = Math.min(400, count - offset);
      const batch = writeBatch(database);
      for (let index = 0; index < size; index += 1) {
        const id = `bulk_${startIndex + offset + index}`;
        batch.set(doc(database, 'users', userId, 'transactions', id), {
          type: 'expense',
          amount: 1000,
          walletId: 'wallet_bank',
          toWalletId: null,
          categoryId: 'category_food',
          note: null,
          date,
          source: 'manual',
          description: 'Bulk',
          payment: null,
          deletedAt: null,
          version: 1,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        });
      }
      await batch.commit();
    }
  });
}

const WIPE_SUBCOLLECTIONS = [
  'wallets',
  'categories',
  'transactions',
  'budgets',
  'goals',
  'recurring_rules',
  'debts',
  'ai_memory',
  'chat_logs',
  'ai_action_log',
] as const;

async function countWipeDocuments(userId: string): Promise<Record<string, number>> {
  return adminRead(async (database) => {
    const counts: Record<string, number> = {};
    for (const name of WIPE_SUBCOLLECTIONS) {
      counts[name] = (await getDocs(collection(database, 'users', userId, name))).size;
    }
    return counts;
  });
}

async function seedWipeExtras(userId: string): Promise<void> {
  const timestamp = new Date().toISOString();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    const entries: Array<[string, string]> = [
      ['budgets', 'budget_wipe'],
      ['recurring_rules', 'rule_wipe'],
      ['debts', 'debt_wipe'],
      ['ai_memory', 'memory_wipe'],
      ['chat_logs', 'chat_wipe'],
    ];
    for (const [name, id] of entries) {
      await setDoc(doc(database, 'users', userId, name, id), { deletedAt: timestamp });
    }
    for (let index = 0; index < 25; index += 1) {
      await setDoc(doc(database, 'users', userId, 'ai_action_log', `action_${index}`), {
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
      });
    }
  });
}

function balanceOf(wallets: readonly Wallet[], id: string): number {
  const wallet = wallets.find((item) => item.id === id);
  assert.ok(wallet, `dompet ${id} tidak ditemukan`);
  return wallet.balance;
}

async function adminRead<T>(read: (database: Firestore) => Promise<T>): Promise<T> {
  let result!: T;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    result = await read(context.firestore());
  });
  return result;
}

async function adminData(path: string[]): Promise<Record<string, unknown> | undefined> {
  return adminRead(async (database) => {
    const snapshot = await getDoc(doc(database, path.join('/')));
    return snapshot.data();
  });
}

function transaction(overrides: Partial<NewTransaction> = {}): NewTransaction {
  return {
    type: 'expense',
    amount: 10_000,
    walletId: 'wallet_bank',
    toWalletId: null,
    categoryId: 'category_food',
    note: 'Uji',
    date: today(),
    source: 'manual',
    description: 'Uji transaksi',
    payment: null,
    deletedAt: null,
    version: 1,
    ...overrides,
  };
}

function goal(overrides: Partial<NewGoal> = {}): NewGoal {
  return {
    title: 'Liburan',
    targetAmount: 5_000_000,
    deadline: null,
    status: 'active',
    deletedAt: null,
    version: 1,
    ...overrides,
  };
}

test('bootstrap baru membuat profil dan 9 kategori tanpa dompet', async () => {
  const store = storeFor();
  const result = await store.ensureBootstrap(ALICE, 'Alice');
  assert.equal(result.kind, 'ready');
  if (result.kind !== 'ready') return;

  assert.equal(result.created, true);
  assert.equal(result.profile.displayName, 'Alice');
  const wallets = await store.listWallets(ALICE);
  const categories = await store.listCategories(ALICE);
  assert.deepEqual(wallets, []);
  assert.deepEqual(categories.map((item) => item.id).sort(), [
    'category_bills',
    'category_entertainment',
    'category_food',
    'category_other',
    'category_other-income',
    'category_salary',
    'category_shopping',
    'category_transport',
    'saldo-awal',
  ]);
  assert.equal(categories.every((item) => item.version === 1), true);
});

test('bootstrap profil aktif hanya membaca satu dokumen dan tetap idempoten', async () => {
  const store = storeFor();
  await store.ensureBootstrap(ALICE, 'Alice');

  const snapshot = () => adminRead(async (database) => {
    const profile = await getDoc(doc(database, 'users', ALICE));
    const wallets = await getDocs(collection(database, 'users', ALICE, 'wallets'));
    const categories = await getDocs(collection(database, 'users', ALICE, 'categories'));
    return {
      profile: profile.data(),
      wallets: wallets.docs.map((item) => ({ id: item.id, ...item.data() })),
      categories: categories.docs.map((item) => ({ id: item.id, ...item.data() })),
    };
  });

  const before = await snapshot();
  const spy = mock.method(store, 'getProfile');
  try {
    const second = await store.ensureBootstrap(ALICE, 'Alice');
    assert.equal(spy.mock.callCount(), 1);
    assert.equal(second.kind, 'ready');
    if (second.kind !== 'ready') return;
    assert.equal(second.created, false);
  } finally {
    spy.mock.restore();
  }

  const after = await snapshot();
  assert.deepEqual(after, before);
});

test('bootstrap dengan wipe pending tidak membuat apa pun', async () => {
  const store = storeFor();
  await store.ensureBootstrap(ALICE, 'Alice');
  await seedWalletFixtures(ALICE);

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    await updateDoc(doc(database, 'users', ALICE), { deletionRequestedAt: new Date().toISOString() });
    await deleteDoc(doc(database, 'users', ALICE, 'wallets', 'wallet_cash'));
  });

  const result = await store.ensureBootstrap(ALICE, 'Alice');
  assert.deepEqual(result, { kind: 'wipe-pending' });

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    const wallets = await getDocs(collection(database, 'users', ALICE, 'wallets'));
    const categories = await getDocs(collection(database, 'users', ALICE, 'categories'));
    assert.equal(wallets.size, 2);
    assert.equal(categories.size, 9);
  });
});

test('wipeAllData menghapus semua data akun dan aman diulang', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  await store.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 1_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));
  await store.createGoal(ALICE, goal());
  await seedWipeExtras(ALICE);

  const progress: WipeProgress[] = [];
  const first = await store.wipeAllData(ALICE, { onProgress: (item) => progress.push(item) });
  assert.equal(first.kind, 'akun-login-tersisa');
  assert.equal(progress.length, 13);
  assert.equal(progress.at(-1)?.percent, 100);
  assert.equal(
    progress.every((item, index) => index === 0 || item.percent >= progress[index - 1].percent),
    true,
  );

  const counts = await countWipeDocuments(ALICE);
  for (const name of WIPE_SUBCOLLECTIONS) assert.equal(counts[name], 0);
  assert.equal(await adminData(['users', ALICE]), undefined);

  const second = await store.wipeAllData(ALICE);
  assert.equal(second.kind, 'akun-login-tersisa');
  assert.deepEqual(await countWipeDocuments(ALICE), counts);
});

test('wipeAllData dapat dilanjutkan setelah berhenti di tengah', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  await store.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 1_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));

  await assert.rejects(
    () => store.wipeAllData(ALICE, {
      onProgress: ({ stage }) => {
        if (stage === 'Menghapus wallets') throw new Error('terhenti');
      },
    }),
    /terhenti/,
  );

  const profile = await adminData(['users', ALICE]);
  assert.notEqual(profile?.deletionRequestedAt, null);
  const partial = await countWipeDocuments(ALICE);
  assert.equal(partial.wallets, 0);
  assert.equal(partial.categories, 9);
  assert.equal(partial.transactions, 1);

  const bootstrap = await store.ensureBootstrap(ALICE, 'Alice');
  assert.deepEqual(bootstrap, { kind: 'wipe-pending' });

  const resumed = await store.wipeAllData(ALICE);
  assert.equal(resumed.kind, 'akun-login-tersisa');
  const final = await countWipeDocuments(ALICE);
  for (const name of WIPE_SUBCOLLECTIONS) assert.equal(final[name], 0);
  assert.equal(await adminData(['users', ALICE]), undefined);
});

test('wipeAllData menghapus ai_action_log dalam batch maksimal 10', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  await seedWipeExtras(ALICE);

  const target = store as unknown as {
    hardDeleteAll(userId: string, name: string, batchSize: number): Promise<void>;
  };
  const original = target.hardDeleteAll.bind(store);
  const sizes: number[] = [];
  target.hardDeleteAll = async (userId, name, batchSize) => {
    if (name === 'ai_action_log') sizes.push(batchSize);
    await original(userId, name, batchSize);
  };

  const result = await store.wipeAllData(ALICE);
  assert.equal(result.kind, 'akun-login-tersisa');
  assert.deepEqual(sizes, [10]);
  assert.equal((await countWipeDocuments(ALICE)).ai_action_log, 0);
});

test('pemasukan, pengeluaran, dan transfer mengubah saldo dompet secara atomik', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);

  await store.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 1_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));
  await store.createTransaction(ALICE, transaction({ amount: 250_000, description: 'Makan' }));
  await store.createTransaction(ALICE, transaction({
    type: 'transfer',
    amount: 300_000,
    walletId: 'wallet_bank',
    toWalletId: 'wallet_ewallet',
    categoryId: null,
    description: 'Isi e-wallet',
  }));

  const wallets = await store.listWallets(ALICE);
  assert.equal(balanceOf(wallets, 'wallet_bank'), 450_000);
  assert.equal(balanceOf(wallets, 'wallet_ewallet'), 300_000);
  assert.equal(balanceOf(wallets, 'wallet_cash'), 0);

  const transactions = await store.listTransactions(ALICE, currentMonth());
  assert.equal(transactions.length, 3);
});

test('edit, soft delete, dan restore transaksi mengikuti delta saldo', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  const created = await store.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 1_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));

  const edited = await store.updateTransaction(ALICE, created.id, { amount: 1_200_000 });
  assert.equal(edited.amount, 1_200_000);
  assert.equal(balanceOf(await store.listWallets(ALICE), 'wallet_bank'), 1_200_000);

  await store.softDeleteTransaction(ALICE, created.id);
  assert.equal(balanceOf(await store.listWallets(ALICE), 'wallet_bank'), 0);
  assert.equal((await store.listTransactions(ALICE, currentMonth())).length, 0);

  await store.restoreTransaction(ALICE, created.id);
  assert.equal(balanceOf(await store.listWallets(ALICE), 'wallet_bank'), 1_200_000);
  assert.equal((await store.listTransactions(ALICE, currentMonth())).length, 1);
});

test('goal membuat kantong savings, deposit, withdraw, dan menjaga saldo saat ditutup', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  await store.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 2_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));

  const created = await store.createGoal(ALICE, goal());
  assert.equal(created.wallet.type, 'savings');
  assert.equal(created.wallet.goalId, created.goal.id);
  assert.equal(created.wallet.balance, 0);

  await store.depositToGoal(ALICE, created.goal.id, 'wallet_bank', 1_000_000);
  const funded = await store.listWallets(ALICE);
  assert.equal(balanceOf(funded, 'wallet_bank'), 1_000_000);
  assert.equal(balanceOf(funded, created.wallet.id), 1_000_000);
  assert.equal(goalCollected(created.goal, funded), 1_000_000);

  await assert.rejects(
    () => store.deleteGoal(ALICE, created.goal.id),
    /kantong nol/,
  );
  await assert.rejects(
    () => store.updateGoal(ALICE, created.goal.id, { status: 'completed' }),
    /kantong nol/,
  );

  await store.withdrawFromGoal(ALICE, created.goal.id, 'wallet_cash', 1_000_000);
  const emptied = await store.listWallets(ALICE);
  assert.equal(balanceOf(emptied, created.wallet.id), 0);
  assert.equal(balanceOf(emptied, 'wallet_cash'), 1_000_000);

  const beforeDeleteGoal = await adminData(['users', ALICE, 'goals', created.goal.id]);
  const beforeDeleteWallet = await adminData(['users', ALICE, 'wallets', created.wallet.id]);
  await store.deleteGoal(ALICE, created.goal.id);
  assert.equal((await store.listGoals(ALICE)).length, 0);
  const remainingWallets = await store.listWallets(ALICE);
  assert.equal(remainingWallets.some((item) => item.id === created.wallet.id), false);
  assert.equal(remainingWallets.some((item) => item.goalId === created.goal.id), false);

  const deletedGoal = await adminData(['users', ALICE, 'goals', created.goal.id]);
  const deletedWallet = await adminData(['users', ALICE, 'wallets', created.wallet.id]);
  assert.notEqual(deletedGoal?.deletedAt, null);
  assert.notEqual(deletedWallet?.deletedAt, null);
  assert.equal(deletedGoal?.version, Number(beforeDeleteGoal?.version) + 1);
  assert.equal(deletedWallet?.version, Number(beforeDeleteWallet?.version) + 1);
});

test('hapus goal bersaldo ditolak tanpa perubahan', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  await store.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 1_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));
  const created = await store.createGoal(ALICE, goal());
  await store.depositToGoal(ALICE, created.goal.id, 'wallet_bank', 500_000);

  const beforeGoal = await adminData(['users', ALICE, 'goals', created.goal.id]);
  const beforeWallet = await adminData(['users', ALICE, 'wallets', created.wallet.id]);
  const actions = [
    () => store.deleteGoal(ALICE, created.goal.id),
    () => store.updateGoal(ALICE, created.goal.id, { status: 'completed' }),
    () => store.updateGoal(ALICE, created.goal.id, { status: 'cancelled' }),
  ];
  for (const action of actions) {
    await assert.rejects(action, (error) => error instanceof GoalHasBalanceError);
    assert.deepEqual(await adminData(['users', ALICE, 'goals', created.goal.id]), beforeGoal);
    assert.deepEqual(await adminData(['users', ALICE, 'wallets', created.wallet.id]), beforeWallet);
  }
});

test('status completed atau cancelled menutup kantong tanpa menghapus goal', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);

  for (const status of ['completed', 'cancelled'] as const) {
    const created = await store.createGoal(ALICE, goal({ title: `Target ${status}` }));
    const updated = await store.updateGoal(ALICE, created.goal.id, { status });
    assert.equal(updated.status, status);

    const wallets = await store.listWallets(ALICE);
    assert.equal(wallets.some((item) => item.id === created.wallet.id), false);
    assert.equal(wallets.some((item) => item.goalId === created.goal.id), false);

    const goalDocument = await adminData(['users', ALICE, 'goals', created.goal.id]);
    const walletDocument = await adminData(['users', ALICE, 'wallets', created.wallet.id]);
    assert.equal(goalDocument?.deletedAt, null);
    assert.equal(goalDocument?.status, status);
    assert.notEqual(walletDocument?.deletedAt, null);
    assert.equal(walletDocument?.version, 2);
  }
});

test('CloudRepository actions mengelola target tabungan lengkap', async () => {
  const repository = cloudRepository();
  await waitForCloudState(repository, (state) => state.status === 'ready');
  const actions = repository.actions;
  assert.ok(actions);
  const store = storeFor();

  await actions.createWallet({ name: 'Bank', type: 'Bank', openingBalance: 2_000_000 });
  const seeded = await waitForCloudState(repository, (state) =>
    state.status === 'ready' && state.pendingWrites === false && state.data.wallets.length === 1,
  );
  if (seeded.status !== 'ready') return;
  const wallet = seeded.data.wallets[0];

  await actions.createGoal({ name: 'Laptop', targetAmount: 5_000_000, deadline: null });
  const created = await waitForCloudState(repository, (state) =>
    state.status === 'ready' && state.pendingWrites === false && state.data.savingsGoals.length === 1,
  );
  if (created.status !== 'ready') return;
  const goal = created.data.savingsGoals[0];
  assert.ok(goal.pocketWalletId);
  assert.equal(goal.status, 'active');
  assert.equal(created.data.wallets.some((item) => item.id === goal.pocketWalletId), false);

  const pocket = (await store.listWallets(ALICE)).find((item) => item.goalId === goal.id);
  assert.ok(pocket);
  assert.equal(pocket.type, 'savings');
  assert.equal(pocket.balance, 0);

  await actions.depositToGoal({
    goalId: goal.id,
    amount: 1_000_000,
    fromWalletId: wallet.id,
    date: today(),
  });
  const funded = await waitForCloudState(repository, (state) =>
    state.status === 'ready'
      && state.pendingWrites === false
      && state.data.savingsGoals[0]?.collected === 1_000_000,
  );
  if (funded.status !== 'ready') return;
  assert.equal(balanceOf(funded.data.wallets, wallet.id), 1_000_000);

  await assert.rejects(
    () => actions.withdrawFromGoal({
      goalId: goal.id,
      amount: 1_500_000,
      toWalletId: wallet.id,
      date: today(),
    }),
    /melebihi saldo/,
  );

  await actions.withdrawFromGoal({
    goalId: goal.id,
    amount: 1_000_000,
    toWalletId: wallet.id,
    date: today(),
  });
  const emptied = await waitForCloudState(repository, (state) =>
    state.status === 'ready'
      && state.pendingWrites === false
      && state.data.savingsGoals[0]?.collected === 0,
  );
  if (emptied.status !== 'ready') return;
  assert.equal(balanceOf(emptied.data.wallets, wallet.id), 2_000_000);

  await actions.depositToGoal({
    goalId: goal.id,
    amount: 500_000,
    fromWalletId: wallet.id,
    date: today(),
  });
  await waitForCloudState(repository, (state) =>
    state.status === 'ready' && state.pendingWrites === false && state.data.savingsGoals[0]?.collected === 500_000,
  );
  const beforeGoal = await adminData(['users', ALICE, 'goals', goal.id]);
  const beforeWallet = await adminData(['users', ALICE, 'wallets', goal.pocketWalletId as string]);
  await assert.rejects(
    () => actions.closeGoal(goal.id, 'completed'),
    (error) => error instanceof GoalHasBalanceError,
  );
  assert.deepEqual(await adminData(['users', ALICE, 'goals', goal.id]), beforeGoal);
  assert.deepEqual(await adminData(['users', ALICE, 'wallets', goal.pocketWalletId as string]), beforeWallet);

  await actions.withdrawFromGoal({
    goalId: goal.id,
    amount: 500_000,
    toWalletId: wallet.id,
    date: today(),
  });
  await waitForCloudState(repository, (state) =>
    state.status === 'ready' && state.pendingWrites === false && state.data.savingsGoals[0]?.collected === 0,
  );
  await actions.closeGoal(goal.id, 'completed');
  const closed = await waitForCloudState(repository, (state) =>
    state.status === 'ready'
      && state.pendingWrites === false
      && state.data.savingsGoals.find((item) => item.id === goal.id)?.status === 'completed',
  );
  assert.equal(closed.status, 'ready');
  assert.equal((await store.listWallets(ALICE)).some((item) => item.id === goal.pocketWalletId), false);

  await actions.createGoal({ name: 'Liburan', targetAmount: 3_000_000, deadline: '2027-12-31' });
  const second = await waitForCloudState(repository, (state) =>
    state.status === 'ready'
      && state.pendingWrites === false
      && state.data.savingsGoals.some((item) => item.name === 'Liburan'),
  );
  if (second.status !== 'ready') return;
  const holiday = second.data.savingsGoals.find((item) => item.name === 'Liburan');
  assert.ok(holiday);
  await actions.deleteGoal(holiday.id);
  const deleted = await waitForCloudState(repository, (state) =>
    state.status === 'ready'
      && state.pendingWrites === false
      && !state.data.savingsGoals.some((item) => item.id === holiday.id),
  );
  assert.equal(deleted.status, 'ready');
  const remaining = await store.listWallets(ALICE);
  assert.equal(remaining.some((item) => item.goalId === holiday.id), false);
  assert.equal((await store.listGoals(ALICE)).some((item) => item.id === holiday.id), false);
});

test('recomputeBalances memperbaiki saldo dari transaksi aktif lewat admin', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  await store.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 1_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));
  await store.createTransaction(ALICE, transaction({ amount: 250_000, description: 'Makan' }));

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'users', ALICE, 'wallets', 'wallet_bank'), { balance: 999 });
  });
  assert.equal(balanceOf(await store.listWallets(ALICE), 'wallet_bank'), 999);

  const adjusted = await store.recomputeBalances(ALICE);
  assert.equal(adjusted, 1);
  assert.equal(balanceOf(await store.listWallets(ALICE), 'wallet_bank'), 750_000);
});

test('dua client bersamaan memakai increment sehingga saldo tidak hilang', async () => {
  const first = storeFor();
  await bootstrapWithWallets(first);
  await first.createTransaction(ALICE, transaction({
    type: 'income',
    amount: 1_000_000,
    categoryId: 'category_salary',
    description: 'Gaji',
  }));

  const second = storeFor();
  await Promise.all([
    first.createTransaction(ALICE, transaction({ amount: 100_000, description: 'Belanja A' })),
    second.createTransaction(ALICE, transaction({ amount: 100_000, description: 'Belanja B' })),
  ]);

  assert.equal(balanceOf(await first.listWallets(ALICE), 'wallet_bank'), 800_000);
});

test('listTransactions hanya berisi transaksi aktif milik pengguna', async () => {
  const alice = storeFor();
  const bob = storeFor(BOB);
  await bootstrapWithWallets(alice);
  await bootstrapWithWallets(bob, BOB, 'Bob');

  const active = await alice.createTransaction(ALICE, transaction({ description: 'Aktif' }));
  const deleted = await alice.createTransaction(ALICE, transaction({ description: 'Terhapus' }));
  await alice.softDeleteTransaction(ALICE, deleted.id);
  await bob.createTransaction(BOB, transaction({ description: 'Milik Bob' }));

  const aliceTransactions = await alice.listTransactions(ALICE, currentMonth());
  assert.deepEqual(aliceTransactions.map((item) => item.id), [active.id]);
  assert.equal(aliceTransactions.some((item) => item.description === 'Milik Bob'), false);
});

test('listMonthTransactions hanya bulan berjalan, aktif, milik sendiri, dan urut terbaru', async () => {
  const alice = storeFor();
  const bob = storeFor(BOB);
  await bootstrapWithWallets(alice);
  await bootstrapWithWallets(bob, BOB, 'Bob');

  const { startDate, endDate } = monthBounds(today());
  const first = await alice.createTransaction(ALICE, transaction({ description: 'Hari pertama', date: startDate }));
  const middle = await alice.createTransaction(ALICE, transaction({ description: 'Tengah', date: shiftDate(startDate, 1) }));
  const last = await alice.createTransaction(ALICE, transaction({ description: 'Hari terakhir', date: endDate }));
  const deleted = await alice.createTransaction(ALICE, transaction({ description: 'Terhapus', date: startDate }));
  await alice.softDeleteTransaction(ALICE, deleted.id);
  await alice.createTransaction(ALICE, transaction({ description: 'Bulan lalu', date: shiftDate(startDate, -1) }));
  await alice.createTransaction(ALICE, transaction({ description: 'Bulan depan', date: shiftDate(endDate, 1) }));
  await bob.createTransaction(BOB, transaction({ description: 'Milik Bob', date: endDate }));

  const result = await alice.listMonthTransactions(ALICE, currentMonth());
  assert.equal(result.truncated, false);
  assert.deepEqual(result.items.map((item) => item.id), [last.id, middle.id, first.id]);
  assert.equal(result.items.some((item) => item.description === 'Milik Bob'), false);
});

test('listMonthTransactions mengembalikan maksimal 1000 dan menandai truncated', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  const date = today();

  await seedTransactionDocuments(ALICE, 1000, date);
  const complete = await store.listMonthTransactions(ALICE, currentMonth());
  assert.equal(complete.items.length, 1000);
  assert.equal(complete.truncated, false);
  assert.equal(periodSummary(complete.items, complete.truncated, date).complete, true);

  await seedTransactionDocuments(ALICE, 1, date, 1000);
  const truncated = await store.listMonthTransactions(ALICE, currentMonth());
  assert.equal(truncated.items.length, 1000);
  assert.equal(truncated.truncated, true);
  assert.equal(periodSummary(truncated.items, truncated.truncated, date).complete, false);
});

test('seed demo deterministik, idempoten, dan berisi 8 transaksi bulan ini', async () => {
  const database = testEnv.authenticatedContext(ALICE).firestore();
  const store = createFirestoreFinzDataStore(database);
  const first = await seedDemoData(database, ALICE, null);
  const second = await seedDemoData(database, ALICE, null);

  assert.deepEqual(second, first);
  assert.equal(first.profileId, ALICE);
  assert.equal(first.wallets, 5);
  assert.equal(first.categories, 9);
  assert.equal(first.transactions, 13);
  assert.equal(first.budgets, 1);
  assert.equal(first.goals, 2);
  assert.equal((await store.getProfile(ALICE))?.displayName, 'Sahabat');

  const wallets = await store.listWallets(ALICE);
  assert.deepEqual(wallets.map((item) => item.id).sort(), [
    'wallet_bank',
    'wallet_cash',
    'wallet_ewallet',
    'wallet_goal_emergency',
    'wallet_goal_laptop',
  ]);
  assert.equal((await store.listCategories(ALICE)).length, 9);
  assert.equal((await store.listTransactions(ALICE, currentMonth())).length, 8);
  assert.equal((await store.listBudgets(ALICE)).length, 1);
  assert.equal((await store.listGoals(ALICE)).length, 2);

  const transactionCount = await getDocs(collection(database, 'users', ALICE, 'transactions'));
  assert.equal(transactionCount.size, 13);
});

function cloudRepository(
  uid = ALICE,
  options: Partial<ConstructorParameters<typeof CloudRepository>[0]> = {},
): CloudRepository {
  return new CloudRepository({
    db: testEnv.authenticatedContext(uid).firestore(),
    uid,
    ...options,
  });
}

function waitForCloudState(
  repository: CloudRepository,
  predicate: (state: FinanceState) => boolean,
  timeoutMs = 10_000,
): Promise<FinanceState> {
  return new Promise((resolve, reject) => {
    let active = true;
    let stop: () => void = () => undefined;
    const timer = setTimeout(() => {
      active = false;
      stop();
      reject(new Error('Batas waktu menunggu state cloud terlampaui.'));
    }, timeoutMs);

    stop = repository.watch((state) => {
      if (!active || !predicate(state)) return;
      active = false;
      clearTimeout(timer);
      resolve(state);
      stop();
    });

    if (!active) stop();
  });
}

function countingSubscribe(): {
  subscribe: CloudSubscribe;
  calls: () => number;
  active: () => number;
} {
  let calls = 0;
  let active = 0;
  const subscribe: CloudSubscribe = (reference, onNext, onError) => {
    calls += 1;
    active += 1;
    const stop: Unsubscribe = onSnapshot(
      reference as Query,
      onNext as (snapshot: QuerySnapshot) => void,
      onError,
    );
    return () => {
      active -= 1;
      stop();
    };
  };
  return { subscribe, calls: () => calls, active: () => active };
}

class TestVisibility implements CloudVisibilitySource {
  visibilityState = 'visible';
  private readonly listeners = new Set<() => void>();

  addEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.delete(listener);
  }

  dispatch(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

test('CloudRepository bootstrap menyajikan profil, kategori, dan dompet kosong', async () => {
  const repository = cloudRepository();
  const state = await waitForCloudState(repository, (item) => item.status === 'ready');
  assert.equal(repository.mode, 'cloud');
  if (state.status !== 'ready') return;

  assert.equal(state.data.profile.displayName, 'Sahabat');
  assert.deepEqual(state.data.wallets, []);
  assert.deepEqual(state.data.categories.map((item) => item.id).sort(), [
    'category_bills',
    'category_entertainment',
    'category_food',
    'category_other',
    'category_other-income',
    'category_salary',
    'category_shopping',
    'category_transport',
  ]);
  assert.equal(state.data.transactions.length, 0);
  assert.equal(state.monthTruncated, false);
});

test('CloudRepository memantau dompet dan transaksi aktif secara langsung', async () => {
  const repository = cloudRepository();
  await waitForCloudState(repository, (item) => item.status === 'ready');
  const states: FinanceState[] = [];
  const stop = repository.watch((state) => states.push(state));

  try {
    await seedWalletFixtures(ALICE);
    await waitForCloudState(repository, (state) =>
      state.status === 'ready' && state.data.wallets.length === WALLET_FIXTURES.length,
    );

    const store = storeFor();
    const created = await store.createTransaction(ALICE, transaction({
      amount: 50_000,
      description: 'Cloud aktif',
    }));
    await waitForCloudState(repository, (state) =>
      state.status === 'ready' && state.data.transactions.some((item) => item.id === created.id),
    );

    await store.softDeleteTransaction(ALICE, created.id);
    const deleted = await waitForCloudState(repository, (state) =>
      state.status === 'ready' && state.data.transactions.length === 0,
    );
    assert.equal(deleted.status, 'ready');
  } finally {
    stop();
  }
});

test('CloudRepository actions membuat dompet dengan saldo awal dan pendingWrites', async () => {
  const repository = cloudRepository();
  const states: FinanceState[] = [];
  const stop = repository.watch((state) => states.push(state));
  try {
    await waitForCloudState(repository, (state) => state.status === 'ready');
    assert.ok(repository.actions);

    const write = repository.actions.createWallet({
      name: 'Dompet awal',
      type: 'Tunai',
      openingBalance: 250_000,
    });
    const optimistic = states.at(-1);
    assert.equal(optimistic?.status === 'ready' ? optimistic.pendingWrites : false, true);

    await write;
    const state = await waitForCloudState(repository, (item) =>
      item.status === 'ready'
      && item.pendingWrites === false
      && item.data.wallets.some((wallet) => wallet.name === 'Dompet awal' && wallet.balance === 250_000),
    );
    if (state.status !== 'ready') return;
    const wallet = state.data.wallets.find((item) => item.name === 'Dompet awal');
    assert.ok(wallet);
    const opening = state.data.transactions.find((item) => item.walletId === wallet.id);
    assert.ok(opening);
    assert.equal(opening.amount, 250_000);
    assert.equal(opening.isOpeningBalance, true);
  } finally {
    stop();
  }
});

test('CloudRepository actions mencatat pengeluaran, pemasukan, dan transfer', async () => {
  const repository = cloudRepository();
  await waitForCloudState(repository, (item) => item.status === 'ready');
  assert.ok(repository.actions);

  await repository.actions.createWallet({ name: 'Tunai', type: 'Tunai', openingBalance: 500_000 });
  await repository.actions.createWallet({ name: 'Bank', type: 'Bank', openingBalance: 100_000 });
  const seeded = await waitForCloudState(repository, (item) =>
    item.status === 'ready'
    && item.data.wallets.length === 2
    && item.pendingWrites === false,
  );
  if (seeded.status !== 'ready') return;
  const cash = seeded.data.wallets.find((item) => item.name === 'Tunai');
  const bank = seeded.data.wallets.find((item) => item.name === 'Bank');
  assert.ok(cash);
  assert.ok(bank);

  await repository.actions.createTransaction({
    type: 'expense',
    amount: 30_000,
    walletId: cash.id,
    categoryId: 'category_food',
    description: 'Makan',
    date: today(),
  });
  await repository.actions.createTransaction({
    type: 'income',
    amount: 200_000,
    walletId: bank.id,
    categoryId: 'category_salary',
    description: 'Gaji',
    date: today(),
  });
  await repository.actions.createTransaction({
    type: 'transfer',
    amount: 50_000,
    walletId: cash.id,
    toWalletId: bank.id,
    description: 'Pindah dana',
    date: today(),
  });

  const state = await waitForCloudState(repository, (item) =>
    item.status === 'ready'
    && item.pendingWrites === false
    && item.data.transactions.length === 5,
  );
  if (state.status !== 'ready') return;

  assert.equal(balanceOf(state.data.wallets, cash.id), 420_000);
  assert.equal(balanceOf(state.data.wallets, bank.id), 350_000);
  const income = state.data.transactions
    .filter((item) => item.type === 'income' && !item.isOpeningBalance)
    .reduce((total, item) => total + item.amount, 0);
  const expense = state.data.transactions
    .filter((item) => item.type === 'expense')
    .reduce((total, item) => total + item.amount, 0);
  assert.equal(income, 200_000);
  assert.equal(expense, 30_000);
});

test('CloudRepository actions menghapus lalu memulihkan transaksi', async () => {
  const repository = cloudRepository();
  await waitForCloudState(repository, (item) => item.status === 'ready');
  assert.ok(repository.actions);

  await repository.actions.createWallet({ name: 'Bank', type: 'Bank', openingBalance: 100_000 });
  const seeded = await waitForCloudState(repository, (item) =>
    item.status === 'ready' && item.data.wallets.length === 1 && item.pendingWrites === false,
  );
  if (seeded.status !== 'ready') return;
  const wallet = seeded.data.wallets[0];

  await repository.actions.createTransaction({
    type: 'expense',
    amount: 40_000,
    walletId: wallet.id,
    categoryId: 'category_food',
    description: 'Hapus saya',
    date: today(),
  });
  const created = await waitForCloudState(repository, (item) =>
    item.status === 'ready'
    && item.pendingWrites === false
    && item.data.transactions.some((transaction) => transaction.title === 'Hapus saya'),
  );
  if (created.status !== 'ready') return;
  const transaction = created.data.transactions.find((item) => item.title === 'Hapus saya');
  assert.ok(transaction);
  assert.equal(balanceOf(created.data.wallets, wallet.id), 60_000);

  await repository.actions.softDeleteTransaction(transaction.id);
  const deleted = await waitForCloudState(repository, (item) =>
    item.status === 'ready'
    && item.pendingWrites === false
    && !item.data.transactions.some((entry) => entry.id === transaction.id),
  );
  if (deleted.status !== 'ready') return;
  assert.equal(balanceOf(deleted.data.wallets, wallet.id), 100_000);

  await repository.actions.restoreTransaction(transaction.id);
  const restored = await waitForCloudState(repository, (item) =>
    item.status === 'ready'
    && item.pendingWrites === false
    && item.data.transactions.some((entry) => entry.id === transaction.id),
  );
  if (restored.status !== 'ready') return;
  assert.equal(balanceOf(restored.data.wallets, wallet.id), 60_000);
});

test('CloudRepository actions menyimpan nama panggilan', async () => {
  const repository = cloudRepository();
  await waitForCloudState(repository, (item) => item.status === 'ready');
  assert.ok(repository.actions);

  await repository.actions.setDisplayName('Rina');
  const state = await waitForCloudState(repository, (item) =>
    item.status === 'ready'
    && item.pendingWrites === false
    && item.data.profile.displayName === 'Rina',
  );
  assert.equal(state.status, 'ready');
});

test('CloudRepository wipe-pending tidak memasang listener', async () => {
  const store = storeFor();
  await store.ensureBootstrap(ALICE, 'Alice');
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'users', ALICE), {
      deletionRequestedAt: new Date().toISOString(),
    });
  });

  const counter = countingSubscribe();
  const repository = cloudRepository(ALICE, { subscribe: counter.subscribe });
  const state = await waitForCloudState(repository, (item) => item.status === 'wipe-pending');
  assert.equal(state.status, 'wipe-pending');
  assert.equal(counter.calls(), 0);
  assert.equal(counter.active(), 0);
});

test('dua subscriber CloudRepository berbagi satu pemasangan listener', async () => {
  const counter = countingSubscribe();
  const repository = cloudRepository(ALICE, { subscribe: counter.subscribe });
  const first: FinanceState[] = [];
  const second: FinanceState[] = [];

  const stopFirst = repository.watch((state) => first.push(state));
  const stopSecond = repository.watch((state) => second.push(state));
  await waitForCloudState(repository, (state) => state.status === 'ready');

  assert.equal(counter.calls(), 6);
  assert.equal(counter.active(), 6);
  assert.deepEqual(first.at(-1), second.at(-1));

  stopFirst();
  assert.equal(counter.active(), 6);
  stopSecond();
  assert.equal(counter.active(), 0);
});

test('CloudRepository menandai transaksi bulan lebih dari 1000 sebagai truncated', async () => {
  await seedTransactionDocuments(ALICE, 1001, today());
  const repository = cloudRepository();
  const state = await waitForCloudState(repository, (item) => item.status === 'ready');
  if (state.status !== 'ready') return;

  assert.equal(state.data.transactions.length, 1000);
  assert.equal(state.monthTruncated, true);
});

async function waitForCondition(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error('Batas waktu kondisi terlampaui.');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

test('CloudRepository memuat ulang transaksi saat bulan berganti dan terlihat', async () => {
  const store = storeFor();
  await bootstrapWithWallets(store);
  await store.createTransaction(ALICE, transaction({
    date: '2026-12-15',
    description: 'Desember',
  }));
  await store.createTransaction(ALICE, transaction({
    date: '2027-01-10',
    description: 'Januari',
  }));

  let now = new Date(2026, 11, 20, 10, 0, 0);
  const visibility = new TestVisibility();
  const counter = countingSubscribe();
  const repository = cloudRepository(ALICE, {
    subscribe: counter.subscribe,
    now: () => now,
    visibility,
  });

  const states: FinanceState[] = [];
  const stop = repository.watch((state) => states.push(state));
  try {
    await waitForCondition(() => {
      const state = states.at(-1);
      return state?.status === 'ready' && state.data.transactions.some((item) => item.title === 'Desember');
    });
    const december = states.at(-1);
    if (december?.status !== 'ready') return;
    assert.equal(december.data.transactions.some((item) => item.title === 'Januari'), false);
    assert.equal(counter.calls(), 6);

    now = new Date(2027, 0, 5, 9, 0, 0);
    visibility.dispatch();

    await waitForCondition(() => {
      const state = states.at(-1);
      return state?.status === 'ready' && state.data.transactions.some((item) => item.title === 'Januari');
    });
    const january = states.at(-1);
    if (january?.status !== 'ready') return;
    assert.equal(january.data.transactions.some((item) => item.title === 'Desember'), false);
    assert.equal(counter.calls(), 7);
  } finally {
    stop();
  }
});

