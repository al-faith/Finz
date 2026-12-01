import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

const ISO = '2026-11-28T00:00:00.000Z';
const ISO_LATER = '2026-11-29T00:00:00.000Z';
const PAST = Timestamp.fromDate(new Date('2020-01-01T00:00:00.000Z'));
const FUTURE = Timestamp.fromDate(new Date('2099-01-01T00:00:00.000Z'));

let testEnv: RulesTestEnvironment;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'finz-rules-test',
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

function aliceDb() {
  return testEnv.authenticatedContext('alice').firestore();
}

function bobDb() {
  return testEnv.authenticatedContext('bob').firestore();
}

function anonDb() {
  return testEnv.unauthenticatedContext().firestore();
}

function userDoc(db: ReturnType<typeof aliceDb>, uid: string) {
  return doc(db, 'users', uid);
}

function colRef(db: ReturnType<typeof aliceDb>, uid: string, name: string) {
  return collection(db, 'users', uid, name);
}

function docRef(db: ReturnType<typeof aliceDb>, uid: string, name: string, id: string) {
  return doc(db, 'users', uid, name, id);
}

async function seedDoc(uid: string, name: string, id: string, data: Record<string, unknown>) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'users', uid, name, id), data);
  });
}

async function seedProfile(uid: string, data: Record<string, unknown>) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'users', uid), data);
  });
}

async function seedLogs(count: number, expiresAt: Timestamp = FUTURE) {
  await seedProfile('alice', profile({ deletionRequestedAt: ISO }));
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (let i = 0; i < count; i += 1) {
      await setDoc(
        doc(db, 'users', 'alice', 'ai_action_log', `batch-${i}`),
        actionLog({ expiresAt }),
      );
    }
  });
}

function profile(overrides: Record<string, unknown> = {}) {
  return {
    displayName: 'Alice',
    schemaVersion: 2,
    aiConsentAt: null,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function wallet(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Dompet tunai',
    type: 'cash',
    balance: 0,
    currency: 'IDR',
    color: '#3B2418',
    icon: 'wallet',
    archived: false,
    sortOrder: 0,
    deletedAt: null,
    version: 1,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function category(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Makan & Minum',
    type: 'expense',
    icon: 'utensils',
    color: '#B4432B',
    isDefault: false,
    archived: false,
    deletedAt: null,
    version: 1,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function transaction(overrides: Record<string, unknown> = {}) {
  return {
    type: 'expense',
    amount: 25000,
    walletId: 'wallet-a',
    toWalletId: null,
    categoryId: 'category-a',
    note: null,
    date: '2026-11-28',
    source: 'manual',
    description: 'Kopi susu',
    payment: 'QRIS',
    deletedAt: null,
    version: 1,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function budget(overrides: Record<string, unknown> = {}) {
  return {
    categoryId: 'category-a',
    monthlyLimit: 300000,
    deletedAt: null,
    version: 1,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function goal(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Dana darurat',
    targetAmount: 10000000,
    deadline: '2027-06-30',
    status: 'active',
    deletedAt: null,
    version: 1,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function recurringRule(overrides: Record<string, unknown> = {}) {
  return {
    description: 'Langganan musik',
    type: 'expense',
    amount: 54000,
    walletId: 'wallet-a',
    categoryId: 'category-a',
    payment: 'OVO',
    frequency: 'monthly',
    interval: 1,
    nextRunAt: '2026-12-01',
    active: true,
    deletedAt: null,
    version: 1,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function debt(overrides: Record<string, unknown> = {}) {
  return {
    direction: 'payable',
    counterparty: 'Warung Bu Sri',
    principal: 100000,
    remaining: 100000,
    walletId: null,
    dueDate: null,
    status: 'open',
    deletedAt: null,
    version: 1,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function aiMemory(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'preference',
    key: 'gaya-bahasa',
    value: 'ringkas',
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function actionLog(overrides: Record<string, unknown> = {}) {
  return {
    entity: 'transaction',
    operation: 'create',
    summary: 'Mencatat kopi',
    before: [],
    after: [{ amount: 25000 }],
    kind: 'apply',
    originActionId: null,
    createdAt: ISO,
    expiresAt: FUTURE,
    ...overrides,
  };
}

function chatLog(overrides: Record<string, unknown> = {}) {
  return {
    sender: 'user',
    messageText: 'Halo Sen',
    attachedWidgetType: 'none',
    widgetPayload: null,
    createdAt: ISO,
    ...overrides,
  };
}

type Factory = (overrides?: Record<string, unknown>) => Record<string, unknown>;

interface SoftSpec {
  name: string;
  make: Factory;
  invalid: Array<{ label: string; overrides: Record<string, unknown> }>;
  extra: Record<string, unknown>;
  edit: Record<string, unknown>;
}

const softSpecs: SoftSpec[] = [
  {
    name: 'wallets',
    make: wallet,
    invalid: [
      { label: 'nama kosong', overrides: { name: '' } },
      { label: 'nama terlalu panjang', overrides: { name: 'x'.repeat(81) } },
      { label: 'enum type salah', overrides: { type: 'gold' } },
      { label: 'balance bukan int', overrides: { balance: '100' } },
      { label: 'currency salah', overrides: { currency: 'USD' } },
      { label: 'sortOrder bukan int', overrides: { sortOrder: '0' } },
    ],
    extra: { userId: 'alice', openingBalance: 0 },
    edit: { name: 'Diubah' },
  },
  {
    name: 'categories',
    make: category,
    invalid: [
      { label: 'nama kosong', overrides: { name: '' } },
      { label: 'nama terlalu panjang', overrides: { name: 'x'.repeat(81) } },
      { label: 'enum type salah', overrides: { type: 'transfer' } },
      { label: 'isDefault bukan bool', overrides: { isDefault: 'yes' } },
      { label: 'icon bukan string', overrides: { icon: 5 } },
    ],
    extra: { userId: 'alice' },
    edit: { name: 'Diubah' },
  },
  {
    name: 'transactions',
    make: transaction,
    invalid: [
      { label: 'amount nol', overrides: { amount: 0 } },
      { label: 'amount negatif', overrides: { amount: -1 } },
      { label: 'amount pecahan', overrides: { amount: 25000.5 } },
      { label: 'enum type salah', overrides: { type: 'pemasukan' } },
      { label: 'tanggal salah', overrides: { date: '28-11-2026' } },
      { label: 'enum source salah', overrides: { source: 'robot' } },
      { label: 'payment terlalu panjang', overrides: { payment: 'x'.repeat(41) } },
      { label: 'note terlalu panjang', overrides: { note: 'x'.repeat(501) } },
      { label: 'deskripsi kosong', overrides: { description: '' } },
      { label: 'deskripsi terlalu panjang', overrides: { description: 'x'.repeat(281) } },
    ],
    extra: { userId: 'alice', legacyId: 1 },
    edit: { description: 'Diubah' },
  },
  {
    name: 'budgets',
    make: budget,
    invalid: [
      { label: 'monthlyLimit nol', overrides: { monthlyLimit: 0 } },
      { label: 'monthlyLimit negatif', overrides: { monthlyLimit: -5 } },
      { label: 'monthlyLimit pecahan', overrides: { monthlyLimit: 1.5 } },
      { label: 'categoryId kosong', overrides: { categoryId: '' } },
    ],
    extra: { userId: 'alice' },
    edit: { monthlyLimit: 500000 },
  },
  {
    name: 'goals',
    make: goal,
    invalid: [
      { label: 'title kosong', overrides: { title: '' } },
      { label: 'targetAmount nol', overrides: { targetAmount: 0 } },
      { label: 'deadline salah', overrides: { deadline: '30-06-2027' } },
      { label: 'enum status salah', overrides: { status: 'done' } },
    ],
    extra: { userId: 'alice', currentAmount: 1000 },
    edit: { title: 'Diubah' },
  },
  {
    name: 'recurring_rules',
    make: recurringRule,
    invalid: [
      { label: 'deskripsi kosong', overrides: { description: '' } },
      { label: 'enum type salah', overrides: { type: 'transfer' } },
      { label: 'amount nol', overrides: { amount: 0 } },
      { label: 'enum frequency salah', overrides: { frequency: 'hourly' } },
      { label: 'interval nol', overrides: { interval: 0 } },
      { label: 'nextRunAt salah', overrides: { nextRunAt: '01-12-2026' } },
      { label: 'active bukan bool', overrides: { active: 'yes' } },
      { label: 'payment terlalu panjang', overrides: { payment: 'x'.repeat(41) } },
    ],
    extra: { userId: 'alice' },
    edit: { description: 'Diubah' },
  },
  {
    name: 'debts',
    make: debt,
    invalid: [
      { label: 'enum direction salah', overrides: { direction: 'loan' } },
      { label: 'counterparty kosong', overrides: { counterparty: '' } },
      { label: 'principal nol', overrides: { principal: 0 } },
      { label: 'remaining negatif', overrides: { remaining: -1 } },
      { label: 'remaining lebih besar dari principal', overrides: { remaining: 200000 } },
      { label: 'enum status salah', overrides: { status: 'closed' } },
    ],
    extra: { userId: 'alice' },
    edit: { counterparty: 'Diubah' },
  },
];

for (const spec of softSpecs) {
  test(`${spec.name}: pemilik bisa create, read, dan list`, async () => {
    const db = aliceDb();
    await assertSucceeds(setDoc(docRef(db, 'alice', spec.name, 'own'), spec.make()));
    await assertSucceeds(getDoc(docRef(db, 'alice', spec.name, 'own')));
    await assertSucceeds(getDocs(colRef(db, 'alice', spec.name)));
  });

  test(`${spec.name}: nilai, enum, tipe, dan panjang salah ditolak`, async () => {
    const db = aliceDb();
    let i = 0;
    for (const item of spec.invalid) {
      await assertFails(
        setDoc(docRef(db, 'alice', spec.name, `bad-${i++}`), spec.make(item.overrides)),
      );
    }
  });

  test(`${spec.name}: field ekstra ditolak (hasOnly)`, async () => {
    const db = aliceDb();
    await assertFails(setDoc(docRef(db, 'alice', spec.name, 'extra'), spec.make(spec.extra)));
  });

  test(`${spec.name}: akses lintas-user ditolak`, async () => {
    await seedDoc('bob', spec.name, 'bob-doc', spec.make());
    const db = aliceDb();
    await assertFails(getDoc(docRef(db, 'bob', spec.name, 'bob-doc')));
    await assertFails(getDocs(colRef(db, 'bob', spec.name)));
    await assertFails(setDoc(docRef(db, 'bob', spec.name, 'intruder'), spec.make()));
    await assertFails(updateDoc(docRef(db, 'bob', spec.name, 'bob-doc'), { version: 2 }));
    await assertFails(deleteDoc(docRef(db, 'bob', spec.name, 'bob-doc')));
    await assertSucceeds(getDoc(docRef(bobDb(), 'bob', spec.name, 'bob-doc')));
  });

  test(`${spec.name}: tanpa auth ditolak untuk read/list/create/update/delete`, async () => {
    await seedDoc('alice', spec.name, 'a-doc', spec.make());
    const db = anonDb();
    await assertFails(getDoc(docRef(db, 'alice', spec.name, 'a-doc')));
    await assertFails(getDocs(colRef(db, 'alice', spec.name)));
    await assertFails(setDoc(docRef(db, 'alice', spec.name, 'anon'), spec.make()));
    await assertFails(updateDoc(docRef(db, 'alice', spec.name, 'a-doc'), { version: 2 }));
    await assertFails(deleteDoc(docRef(db, 'alice', spec.name, 'a-doc')));
  });

  test(`${spec.name}: soft delete, restore, dan hard delete`, async () => {
    const db = aliceDb();
    const ref = docRef(db, 'alice', spec.name, 'lifecycle');
    await assertSucceeds(setDoc(ref, spec.make()));

    await assertFails(deleteDoc(ref));

    await assertSucceeds(updateDoc(ref, { deletedAt: ISO_LATER, version: 2 }));
    await assertFails(updateDoc(ref, { ...spec.edit, version: 3 }));

    await assertSucceeds(updateDoc(ref, { deletedAt: null, version: 3 }));
    await assertSucceeds(updateDoc(ref, { deletedAt: ISO_LATER, version: 4 }));

    await assertSucceeds(deleteDoc(ref));
  });

  test(`${spec.name}: version lompat dan basi ditolak`, async () => {
    const db = aliceDb();
    const ref = docRef(db, 'alice', spec.name, 'version');
    await assertSucceeds(setDoc(ref, spec.make()));

    await assertFails(updateDoc(ref, { ...spec.edit, version: 3 }));
    await assertFails(updateDoc(ref, { ...spec.edit, version: 1 }));
    await assertSucceeds(updateDoc(ref, { ...spec.edit, version: 2 }));
  });

  test(`${spec.name}: createdAt tidak boleh berubah saat update`, async () => {
    const db = aliceDb();
    const ref = docRef(db, 'alice', spec.name, 'created-immutable');
    await assertSucceeds(setDoc(ref, spec.make()));

    await assertFails(
      updateDoc(ref, { ...spec.edit, createdAt: ISO_LATER, version: 2 }),
    );
    await assertSucceeds(updateDoc(ref, { ...spec.edit, version: 2 }));
  });

  test(`${spec.name}: dua penulis basi dengan increment`, async () => {
    const db = aliceDb();
    const ref = docRef(db, 'alice', spec.name, 'increment');
    await assertSucceeds(setDoc(ref, spec.make()));

    await assertSucceeds(updateDoc(ref, { version: increment(1) }));
    await assertSucceeds(updateDoc(ref, { version: increment(1) }));

    const snapshot = await getDoc(ref);
    assert.equal(snapshot.data()?.version, 3);
  });

  test(`${spec.name}: create wajib version 1 dan deletedAt null`, async () => {
    const db = aliceDb();
    await assertFails(setDoc(docRef(db, 'alice', spec.name, 'v0'), spec.make({ version: 0 })));
    await assertFails(setDoc(docRef(db, 'alice', spec.name, 'v2'), spec.make({ version: 2 })));
    await assertFails(
      setDoc(docRef(db, 'alice', spec.name, 'deleted'), spec.make({ deletedAt: ISO })),
    );

    const noDeletedAt = spec.make();
    delete (noDeletedAt as { deletedAt?: unknown }).deletedAt;
    await assertFails(setDoc(docRef(db, 'alice', spec.name, 'no-deleted'), noDeletedAt));

    const noVersion = spec.make();
    delete (noVersion as { version?: unknown }).version;
    await assertFails(setDoc(docRef(db, 'alice', spec.name, 'no-version'), noVersion));
  });
}

test('profil: pemilik bisa create, read, dan update', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(userDoc(db, 'alice'), profile()));
  await assertSucceeds(getDoc(userDoc(db, 'alice')));
  await assertSucceeds(updateDoc(userDoc(db, 'alice'), { displayName: 'Alice Baru' }));
  await assertSucceeds(
    getDocs(query(collection(db, 'users'), where(documentId(), '==', 'alice'))),
  );
  await assertFails(getDocs(collection(db, 'users')));
});

test('profil: nilai, tipe, panjang, dan field ekstra salah ditolak', async () => {
  const db = aliceDb();
  await assertFails(setDoc(userDoc(db, 'alice'), profile({ schemaVersion: 1 })));
  await assertFails(setDoc(userDoc(db, 'alice'), profile({ displayName: 'x'.repeat(81) })));
  await assertFails(setDoc(userDoc(db, 'alice'), profile({ aiConsentAt: 123 })));
  await assertFails(setDoc(userDoc(db, 'alice'), profile({ userId: 'alice' })));
});

test('profil: akses lintas-user ditolak', async () => {
  await seedProfile('bob', profile());
  const db = aliceDb();
  await assertFails(getDoc(userDoc(db, 'bob')));
  await assertFails(setDoc(userDoc(db, 'bob'), profile()));
  await assertFails(updateDoc(userDoc(db, 'bob'), { displayName: 'Diambil' }));
  await assertFails(deleteDoc(userDoc(db, 'bob')));
  await assertSucceeds(getDoc(userDoc(bobDb(), 'bob')));
});

test('profil: tanpa auth ditolak untuk read/create/update/delete', async () => {
  await seedProfile('alice', profile());
  const db = anonDb();
  await assertFails(getDoc(userDoc(db, 'alice')));
  await assertFails(setDoc(userDoc(db, 'alice'), profile()));
  await assertFails(updateDoc(userDoc(db, 'alice'), { displayName: 'Anon' }));
  await assertFails(deleteDoc(userDoc(db, 'alice')));
});

test('profil: pemilik boleh menghapus dokumen profil', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(userDoc(db, 'alice'), profile()));
  await assertSucceeds(deleteDoc(userDoc(db, 'alice')));
});

test('profil: createdAt tidak boleh berubah saat update', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(userDoc(db, 'alice'), profile()));
  await assertFails(updateDoc(userDoc(db, 'alice'), { createdAt: ISO_LATER }));
  await assertSucceeds(updateDoc(userDoc(db, 'alice'), { displayName: 'Alice Baru' }));
});

test('profil: deletionRequestedAt opsional, timestamp string atau null', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(userDoc(db, 'alice'), profile()));
  await assertSucceeds(updateDoc(userDoc(db, 'alice'), { deletionRequestedAt: ISO }));
  await assertSucceeds(updateDoc(userDoc(db, 'alice'), { deletionRequestedAt: null }));
  await assertFails(updateDoc(userDoc(db, 'alice'), { deletionRequestedAt: 123 }));

  const bob = bobDb();
  await assertSucceeds(setDoc(userDoc(bob, 'bob'), profile({ deletionRequestedAt: ISO })));
  await assertFails(setDoc(userDoc(bob, 'bob'), profile({ deletionRequestedAt: 123 })));
});

test('wallet savings wajib punya goalId', async () => {
  const db = aliceDb();
  await assertFails(
    setDoc(docRef(db, 'alice', 'wallets', 'savings-no-goal'), wallet({ type: 'savings' })),
  );
  await assertSucceeds(
    setDoc(
      docRef(db, 'alice', 'wallets', 'savings-ok'),
      wallet({ type: 'savings', goalId: 'goal-a' }),
    ),
  );
});

test('wallet non-savings tidak boleh punya goalId', async () => {
  const db = aliceDb();
  await assertFails(
    setDoc(docRef(db, 'alice', 'wallets', 'cash-goal'), wallet({ goalId: 'goal-a' })),
  );
  await assertSucceeds(
    setDoc(docRef(db, 'alice', 'wallets', 'cash-null-goal'), wallet({ goalId: null })),
  );
});

test('wallet: type dan goalId tidak boleh berubah saat update', async () => {
  const db = aliceDb();
  const cashRef = docRef(db, 'alice', 'wallets', 'immutable-cash');
  await assertSucceeds(setDoc(cashRef, wallet()));
  await assertFails(updateDoc(cashRef, { type: 'bank', version: 2 }));
  await assertSucceeds(updateDoc(cashRef, { name: 'Baru', version: 2 }));

  const savingsRef = docRef(db, 'alice', 'wallets', 'immutable-savings');
  await assertSucceeds(setDoc(savingsRef, wallet({ type: 'savings', goalId: 'goal-a' })));
  await assertFails(updateDoc(savingsRef, { goalId: 'goal-b', version: 2 }));
  await assertFails(updateDoc(savingsRef, { type: 'cash', goalId: null, version: 2 }));
  await assertSucceeds(updateDoc(savingsRef, { name: 'Baru', version: 2 }));
});

test('transfer ke dan dari savings valid, sumber sama tujuan ditolak', async () => {
  const db = aliceDb();
  await assertSucceeds(
    setDoc(
      docRef(db, 'alice', 'transactions', 'to-savings'),
      transaction({
        type: 'transfer',
        walletId: 'cash-a',
        toWalletId: 'savings-a',
        categoryId: null,
      }),
    ),
  );
  await assertSucceeds(
    setDoc(
      docRef(db, 'alice', 'transactions', 'from-savings'),
      transaction({
        type: 'transfer',
        walletId: 'savings-a',
        toWalletId: 'cash-a',
        categoryId: null,
      }),
    ),
  );
  await assertFails(
    setDoc(
      docRef(db, 'alice', 'transactions', 'same-savings'),
      transaction({
        type: 'transfer',
        walletId: 'savings-a',
        toWalletId: 'savings-a',
        categoryId: null,
      }),
    ),
  );
});

test('transaksi: payment opsional dan string bebas sampai 40 karakter', async () => {
  const db = aliceDb();
  await assertSucceeds(
    setDoc(docRef(db, 'alice', 'transactions', 'pay-free'), transaction({ payment: 'GoPay' })),
  );
  const noPayment = transaction();
  delete (noPayment as { payment?: unknown }).payment;
  await assertSucceeds(
    setDoc(docRef(db, 'alice', 'transactions', 'pay-absent'), noPayment),
  );
  await assertSucceeds(
    setDoc(docRef(db, 'alice', 'transactions', 'pay-40'), transaction({ payment: 'x'.repeat(40) })),
  );
  await assertFails(
    setDoc(
      docRef(db, 'alice', 'transactions', 'pay-41'),
      transaction({ payment: 'x'.repeat(41) }),
    ),
  );
});

test('transaksi: note maksimal 500 karakter', async () => {
  const db = aliceDb();
  await assertSucceeds(
    setDoc(docRef(db, 'alice', 'transactions', 'note-500'), transaction({ note: 'x'.repeat(500) })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'transactions', 'note-501'), transaction({ note: 'x'.repeat(501) })),
  );
});

test('recurring_rules: payment opsional dan string bebas sampai 40 karakter', async () => {
  const db = aliceDb();
  await assertSucceeds(
    setDoc(
      docRef(db, 'alice', 'recurring_rules', 'pay-free'),
      recurringRule({ payment: 'GoPay' }),
    ),
  );
  const noPayment = recurringRule();
  delete (noPayment as { payment?: unknown }).payment;
  await assertSucceeds(
    setDoc(docRef(db, 'alice', 'recurring_rules', 'pay-absent'), noPayment),
  );
  await assertFails(
    setDoc(
      docRef(db, 'alice', 'recurring_rules', 'pay-41'),
      recurringRule({ payment: 'x'.repeat(41) }),
    ),
  );
});

test('ai_memory: pemilik create/read/update/delete, hard delete diizinkan', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(docRef(db, 'alice', 'ai_memory', 'mem'), aiMemory()));
  await assertSucceeds(getDoc(docRef(db, 'alice', 'ai_memory', 'mem')));
  await assertSucceeds(getDocs(colRef(db, 'alice', 'ai_memory')));
  await assertSucceeds(updateDoc(docRef(db, 'alice', 'ai_memory', 'mem'), { value: 'detail' }));
  await assertSucceeds(deleteDoc(docRef(db, 'alice', 'ai_memory', 'mem')));
});

test('ai_memory: createdAt tidak boleh berubah saat update', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(docRef(db, 'alice', 'ai_memory', 'created'), aiMemory()));
  await assertFails(
    updateDoc(docRef(db, 'alice', 'ai_memory', 'created'), { createdAt: ISO_LATER }),
  );
  await assertSucceeds(
    updateDoc(docRef(db, 'alice', 'ai_memory', 'created'), { value: 'baru' }),
  );
});

test('ai_memory: nilai/enum/tipe/panjang dan field ekstra ditolak', async () => {
  const db = aliceDb();
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_memory', 'bad-kind'), aiMemory({ kind: 'note' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_memory', 'long'), aiMemory({ value: 'x'.repeat(4001) })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_memory', 'bad-key'), aiMemory({ key: '' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_memory', 'extra'), aiMemory({ userId: 'alice' })),
  );
});

test('ai_memory: akses lintas-user dan tanpa auth ditolak', async () => {
  await seedDoc('bob', 'ai_memory', 'bob-mem', aiMemory());
  const db = aliceDb();
  await assertFails(getDoc(docRef(db, 'bob', 'ai_memory', 'bob-mem')));
  await assertFails(getDocs(colRef(db, 'bob', 'ai_memory')));
  await assertFails(setDoc(docRef(db, 'bob', 'ai_memory', 'x'), aiMemory()));
  await assertFails(updateDoc(docRef(db, 'bob', 'ai_memory', 'bob-mem'), { value: 'x' }));
  await assertFails(deleteDoc(docRef(db, 'bob', 'ai_memory', 'bob-mem')));

  await seedDoc('alice', 'ai_memory', 'a-mem', aiMemory());
  const anon = anonDb();
  await assertFails(getDoc(docRef(anon, 'alice', 'ai_memory', 'a-mem')));
  await assertFails(getDocs(colRef(anon, 'alice', 'ai_memory')));
  await assertFails(setDoc(docRef(anon, 'alice', 'ai_memory', 'x'), aiMemory()));
  await assertFails(updateDoc(docRef(anon, 'alice', 'ai_memory', 'a-mem'), { value: 'x' }));
  await assertFails(deleteDoc(docRef(anon, 'alice', 'ai_memory', 'a-mem')));
});

test('chat_logs: pemilik create/read/delete, update selalu ditolak', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(docRef(db, 'alice', 'chat_logs', 'chat'), chatLog()));
  await assertSucceeds(getDoc(docRef(db, 'alice', 'chat_logs', 'chat')));
  await assertSucceeds(getDocs(colRef(db, 'alice', 'chat_logs')));
  await assertFails(updateDoc(docRef(db, 'alice', 'chat_logs', 'chat'), { messageText: 'Diubah' }));
  await assertSucceeds(deleteDoc(docRef(db, 'alice', 'chat_logs', 'chat')));
});

test('chat_logs: nilai/enum/tipe/panjang dan field ekstra ditolak', async () => {
  const db = aliceDb();
  await assertFails(
    setDoc(docRef(db, 'alice', 'chat_logs', 'bad-sender'), chatLog({ sender: 'system' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'chat_logs', 'empty'), chatLog({ messageText: '' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'chat_logs', 'long'), chatLog({ messageText: 'x'.repeat(8001) })),
  );
  await assertFails(
    setDoc(
      docRef(db, 'alice', 'chat_logs', 'bad-widget'),
      chatLog({ attachedWidgetType: 'image' }),
    ),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'chat_logs', 'extra'), chatLog({ userId: 'alice' })),
  );
});

test('chat_logs: akses lintas-user dan tanpa auth ditolak', async () => {
  await seedDoc('bob', 'chat_logs', 'bob-chat', chatLog());
  const db = aliceDb();
  await assertFails(getDoc(docRef(db, 'bob', 'chat_logs', 'bob-chat')));
  await assertFails(getDocs(colRef(db, 'bob', 'chat_logs')));
  await assertFails(setDoc(docRef(db, 'bob', 'chat_logs', 'x'), chatLog()));
  await assertFails(updateDoc(docRef(db, 'bob', 'chat_logs', 'bob-chat'), { messageText: 'x' }));
  await assertFails(deleteDoc(docRef(db, 'bob', 'chat_logs', 'bob-chat')));

  await seedDoc('alice', 'chat_logs', 'a-chat', chatLog());
  const anon = anonDb();
  await assertFails(getDoc(docRef(anon, 'alice', 'chat_logs', 'a-chat')));
  await assertFails(getDocs(colRef(anon, 'alice', 'chat_logs')));
  await assertFails(setDoc(docRef(anon, 'alice', 'chat_logs', 'x'), chatLog()));
  await assertFails(updateDoc(docRef(anon, 'alice', 'chat_logs', 'a-chat'), { messageText: 'x' }));
  await assertFails(deleteDoc(docRef(anon, 'alice', 'chat_logs', 'a-chat')));
});

test('ai_action_log: pemilik create dan read, update selalu ditolak', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(docRef(db, 'alice', 'ai_action_log', 'log'), actionLog()));
  await assertSucceeds(getDoc(docRef(db, 'alice', 'ai_action_log', 'log')));
  await assertSucceeds(getDocs(colRef(db, 'alice', 'ai_action_log')));
  await assertFails(
    updateDoc(docRef(db, 'alice', 'ai_action_log', 'log'), { summary: 'Diubah' }),
  );
});

test('ai_action_log: nilai/enum/tipe/panjang dan field ekstra ditolak', async () => {
  const db = aliceDb();
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_action_log', 'bad-entity'), actionLog({ entity: 'account' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_action_log', 'bad-op'), actionLog({ operation: 'read' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_action_log', 'empty'), actionLog({ summary: '' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_action_log', 'bad-before'), actionLog({ before: 'x' })),
  );
  await assertFails(
    setDoc(docRef(db, 'alice', 'ai_action_log', 'bad-kind'), actionLog({ kind: 'redo' })),
  );
  await assertFails(
    setDoc(
      docRef(db, 'alice', 'ai_action_log', 'bad-expiry'),
      actionLog({ expiresAt: '2099-01-01T00:00:00.000Z' }),
    ),
  );
  await assertFails(
    setDoc(
      docRef(db, 'alice', 'ai_action_log', 'extra'),
      actionLog({ userId: 'alice' }),
    ),
  );
});

test('ai_action_log: delete sebelum expiresAt ditolak, sesudah expiresAt sukses', async () => {
  await seedDoc('alice', 'ai_action_log', 'future', actionLog({ expiresAt: FUTURE }));
  await seedDoc('alice', 'ai_action_log', 'past', actionLog({ expiresAt: PAST }));
  const db = aliceDb();
  await assertFails(deleteDoc(docRef(db, 'alice', 'ai_action_log', 'future')));
  await assertSucceeds(deleteDoc(docRef(db, 'alice', 'ai_action_log', 'past')));
});

test('ai_action_log: delete sebelum expiresAt dengan penanda kosong ditolak', async () => {
  await seedProfile('alice', profile({ deletionRequestedAt: null }));
  await seedDoc('alice', 'ai_action_log', 'future-empty-marker', actionLog({ expiresAt: FUTURE }));
  await assertFails(
    deleteDoc(docRef(aliceDb(), 'alice', 'ai_action_log', 'future-empty-marker')),
  );
});

test('ai_action_log: delete sebelum expiresAt dengan deletionRequestedAt terisi diterima', async () => {
  await seedProfile('alice', profile({ deletionRequestedAt: ISO }));
  await seedDoc('alice', 'ai_action_log', 'future-marker', actionLog({ expiresAt: FUTURE }));
  await assertSucceeds(
    deleteDoc(docRef(aliceDb(), 'alice', 'ai_action_log', 'future-marker')),
  );
});

test('ai_action_log: delete sebelum expiresAt tanpa dokumen profil ditolak', async () => {
  await seedDoc('alice', 'ai_action_log', 'future-no-profile', actionLog({ expiresAt: FUTURE }));
  await assertFails(
    deleteDoc(docRef(aliceDb(), 'alice', 'ai_action_log', 'future-no-profile')),
  );
});

test('ai_action_log: setelah expiresAt diterima tanpa penanda', async () => {
  await seedProfile('alice', profile({ deletionRequestedAt: null }));
  await seedDoc('alice', 'ai_action_log', 'past-no-marker', actionLog({ expiresAt: PAST }));
  await assertSucceeds(deleteDoc(docRef(aliceDb(), 'alice', 'ai_action_log', 'past-no-marker')));
});

test('ai_action_log: log kedaluwarsa dan profil tidak ada tetap boleh dihapus', async () => {
  await seedDoc('alice', 'ai_action_log', 'past-no-profile', actionLog({ expiresAt: PAST }));
  await assertSucceeds(deleteDoc(docRef(aliceDb(), 'alice', 'ai_action_log', 'past-no-profile')));
});

test('ai_action_log: setelah profil dihapus tanpa penanda tetap ditolak sebelum expiresAt', async () => {
  const db = aliceDb();
  await assertSucceeds(setDoc(userDoc(db, 'alice'), profile({ deletionRequestedAt: null })));
  await seedDoc('alice', 'ai_action_log', 'future-profile-deleted', actionLog({ expiresAt: FUTURE }));
  await assertSucceeds(deleteDoc(userDoc(db, 'alice')));
  await assertFails(
    deleteDoc(docRef(db, 'alice', 'ai_action_log', 'future-profile-deleted')),
  );
});

test('ai_action_log: batch hapus 10 log dengan penanda diterima', async () => {
  await seedLogs(10);
  const db = aliceDb();
  const batch = writeBatch(db);
  for (let i = 0; i < 10; i += 1) {
    batch.delete(docRef(db, 'alice', 'ai_action_log', `batch-${i}`));
  }
  await assertSucceeds(batch.commit());
});

test('ai_action_log: batch hapus 20 log dengan penanda diterima', async () => {
  await seedLogs(20);
  const db = aliceDb();
  const batch = writeBatch(db);
  for (let i = 0; i < 20; i += 1) {
    batch.delete(docRef(db, 'alice', 'ai_action_log', `batch-${i}`));
  }
  await assertSucceeds(batch.commit());
});

test('ai_action_log: batch hapus 30 log dengan penanda diterima', async () => {
  await seedLogs(30);
  const db = aliceDb();
  const batch = writeBatch(db);
  for (let i = 0; i < 30; i += 1) {
    batch.delete(docRef(db, 'alice', 'ai_action_log', `batch-${i}`));
  }
  await assertSucceeds(batch.commit());
});

test('ai_action_log: akses lintas-user dan tanpa auth ditolak', async () => {
  await seedDoc('bob', 'ai_action_log', 'bob-log', actionLog({ expiresAt: PAST }));
  const db = aliceDb();
  await assertFails(getDoc(docRef(db, 'bob', 'ai_action_log', 'bob-log')));
  await assertFails(getDocs(colRef(db, 'bob', 'ai_action_log')));
  await assertFails(setDoc(docRef(db, 'bob', 'ai_action_log', 'x'), actionLog()));
  await assertFails(updateDoc(docRef(db, 'bob', 'ai_action_log', 'bob-log'), { summary: 'x' }));
  await assertFails(deleteDoc(docRef(db, 'bob', 'ai_action_log', 'bob-log')));

  await seedDoc('alice', 'ai_action_log', 'a-log', actionLog({ expiresAt: PAST }));
  const anon = anonDb();
  await assertFails(getDoc(docRef(anon, 'alice', 'ai_action_log', 'a-log')));
  await assertFails(getDocs(colRef(anon, 'alice', 'ai_action_log')));
  await assertFails(setDoc(docRef(anon, 'alice', 'ai_action_log', 'x'), actionLog()));
  await assertFails(
    updateDoc(docRef(anon, 'alice', 'ai_action_log', 'a-log'), { summary: 'x' }),
  );
  await assertFails(deleteDoc(docRef(anon, 'alice', 'ai_action_log', 'a-log')));
});
