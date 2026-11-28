import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

const ISO = '2026-11-28T00:00:00.000Z';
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

function alice() {
  return testEnv.authenticatedContext('alice').firestore();
}

function bob() {
  return testEnv.authenticatedContext('bob').firestore();
}

function wallet(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    userId,
    name: 'Dompet tunai',
    type: 'cash',
    openingBalance: 0,
    currency: 'IDR',
    color: '#8a6a9a',
    icon: 'wallet',
    archived: false,
    sortOrder: 0,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function transaction(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    userId,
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
    legacyId: null,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

function actionLog(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    userId,
    entity: 'transaction',
    operation: 'create',
    summary: 'Mencatat kopi',
    before: [],
    after: [{ amount: 25000 }],
    kind: 'apply',
    originActionId: null,
    createdAt: ISO,
    expiresAt: '2026-12-28T00:00:00.000Z',
    ...overrides,
  };
}

async function seedBobWallet() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'wallets', 'wallet-bob'), wallet('bob'));
  });
}

test('user A tidak bisa membaca data user B', async () => {
  await seedBobWallet();
  await assertFails(getDoc(doc(alice(), 'wallets', 'wallet-bob')));
  await assertSucceeds(getDoc(doc(bob(), 'wallets', 'wallet-bob')));
});

test('query list wajib memfilter userId', async () => {
  await seedBobWallet();
  await assertSucceeds(setDoc(doc(alice(), 'wallets', 'wallet-alice'), wallet('alice')));
  await assertFails(getDocs(collection(alice(), 'wallets')));
  await assertSucceeds(getDocs(query(collection(alice(), 'wallets'), where('userId', '==', 'alice'))));
});

test('user A tidak bisa membuat dokumen atas nama user B', async () => {
  await assertFails(setDoc(doc(alice(), 'wallets', 'wallet-palsu'), wallet('bob')));
  await assertSucceeds(setDoc(doc(alice(), 'wallets', 'wallet-alice'), wallet('alice')));
});

test('user A tidak bisa mengubah atau menghapus data user B', async () => {
  await seedBobWallet();
  await assertFails(updateDoc(doc(alice(), 'wallets', 'wallet-bob'), { name: 'Diambil alih' }));
  await assertFails(deleteDoc(doc(alice(), 'wallets', 'wallet-bob')));
});

test('pengguna tanpa auth ditolak', async () => {
  const anonymous = testEnv.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(anonymous, 'wallets', 'wallet-x'), wallet('alice')));
  await assertFails(getDoc(doc(anonymous, 'wallets', 'wallet-x')));
});

test('transaksi valid milik sendiri bisa dibuat dan dibaca', async () => {
  await assertSucceeds(setDoc(doc(alice(), 'transactions', 'tx-a'), transaction('alice')));
  await assertSucceeds(getDoc(doc(alice(), 'transactions', 'tx-a')));
});

test('transaksi menolak amount negatif, nol, dan pecahan', async () => {
  for (const [id, amount] of [['neg', -1], ['zero', 0], ['float', 25000.5]] as const) {
    await assertFails(setDoc(doc(alice(), 'transactions', id), transaction('alice', { amount })));
  }
});

test('transaksi menolak field wajib yang hilang dan tipe salah', async () => {
  const missing = transaction('alice');
  delete (missing as { description?: unknown }).description;
  await assertFails(setDoc(doc(alice(), 'transactions', 'missing'), missing));
  await assertFails(setDoc(doc(alice(), 'transactions', 'bad-type'), transaction('alice', { type: 'pemasukan' })));
  await assertFails(setDoc(doc(alice(), 'transactions', 'bad-date'), transaction('alice', { date: '28-11-2026' })));
});

test('transfer wajib punya dompet tujuan dan tanpa kategori', async () => {
  await assertSucceeds(
    setDoc(doc(alice(), 'transactions', 'transfer-valid'), transaction('alice', {
      type: 'transfer',
      walletId: 'wallet-a',
      toWalletId: 'wallet-b',
      categoryId: null,
    })),
  );
  await assertFails(
    setDoc(doc(alice(), 'transactions', 'transfer-same'), transaction('alice', {
      type: 'transfer',
      walletId: 'wallet-a',
      toWalletId: 'wallet-a',
      categoryId: null,
    })),
  );
  await assertFails(
    setDoc(doc(alice(), 'transactions', 'transfer-category'), transaction('alice', {
      type: 'transfer',
      walletId: 'wallet-a',
      toWalletId: 'wallet-b',
      categoryId: 'category-a',
    })),
  );
});

test('ai_action_log hanya boleh create, tidak boleh update atau delete', async () => {
  await assertSucceeds(setDoc(doc(alice(), 'ai_action_log', 'action-a'), actionLog('alice')));
  await assertFails(updateDoc(doc(alice(), 'ai_action_log', 'action-a'), { summary: 'Diubah' }));
  await assertFails(deleteDoc(doc(alice(), 'ai_action_log', 'action-a')));
});

test('user A tidak bisa membaca ai_action_log user B', async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'ai_action_log', 'action-b'), actionLog('bob'));
  });
  await assertFails(getDoc(doc(alice(), 'ai_action_log', 'action-b')));
});

test('profil hanya boleh dibuat untuk uid sendiri', async () => {
  const profile = {
    userId: 'alice',
    displayName: 'Alice',
    schemaVersion: 2,
    aiConsentAt: null,
    createdAt: ISO,
    updatedAt: ISO,
  };
  await assertSucceeds(setDoc(doc(alice(), 'profiles', 'alice'), profile));
  await assertFails(setDoc(doc(alice(), 'profiles', 'bob'), { ...profile, userId: 'bob' }));
  await assertFails(setDoc(doc(alice(), 'profiles', 'alice'), { ...profile, schemaVersion: 1 }));
});

test('budget dan goal memvalidasi angka dan status', async () => {
  await assertSucceeds(
    setDoc(doc(alice(), 'budgets', 'budget-a'), {
      userId: 'alice',
      categoryId: 'category-a',
      monthlyLimit: 300000,
      createdAt: ISO,
      updatedAt: ISO,
    }),
  );
  await assertFails(
    setDoc(doc(alice(), 'budgets', 'budget-b'), {
      userId: 'alice',
      categoryId: 'category-a',
      monthlyLimit: 0,
      createdAt: ISO,
      updatedAt: ISO,
    }),
  );

  await assertSucceeds(
    setDoc(doc(alice(), 'goals', 'goal-a'), {
      userId: 'alice',
      title: 'Dana darurat',
      targetAmount: 10000000,
      currentAmount: 1000000,
      deadline: '2027-06-30',
      status: 'active',
      createdAt: ISO,
      updatedAt: ISO,
    }),
  );
  await assertFails(
    setDoc(doc(alice(), 'goals', 'goal-b'), {
      userId: 'alice',
      title: 'Dana darurat',
      targetAmount: 1000000,
      currentAmount: 2000000,
      deadline: null,
      status: 'active',
      createdAt: ISO,
      updatedAt: ISO,
    }),
  );
});
