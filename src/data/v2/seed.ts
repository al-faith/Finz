import { doc, getDoc, writeBatch, type Firestore } from 'firebase/firestore';

import { DEFAULT_CATEGORIES } from './defaults.ts';
import {
  COLLECTIONS,
  FINZ_SCHEMA_VERSION,
  type AiActionLog,
  type AiMemory,
  type Budget,
  type Category,
  type ChatLog,
  type Debt,
  type Goal,
  type Profile,
  type RecurringRule,
  type Transaction,
  type Wallet,
} from './models.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

function iso(value: Date): string {
  return value.toISOString();
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function daysAgo(days: number): string {
  return dateOnly(new Date(Date.now() - days * DAY_MS));
}

function daysFromNow(days: number): string {
  return dateOnly(new Date(Date.now() + days * DAY_MS));
}

function id(userId: string, suffix: string): string {
  return `${userId}_${suffix}`;
}

function withoutId<T extends { id: string }>(value: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = value;
  return rest;
}

export interface DemoSeedResult {
  profileId: string;
  wallets: number;
  categories: number;
  transactions: number;
  budgets: number;
  goals: number;
  recurringRules: number;
  debts: number;
  aiMemory: number;
  aiActions: number;
  chatLogs: number;
}

export async function seedDemoData(database: Firestore, userId: string, displayName: string | null): Promise<DemoSeedResult> {
  const batch = writeBatch(database);
  const timestamp = iso(new Date());
  const profile: Profile = {
    userId,
    displayName: displayName ?? 'Demo Finz',
    schemaVersion: FINZ_SCHEMA_VERSION,
    aiConsentAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  batch.set(doc(database, COLLECTIONS.profiles, userId), profile);

  const walletIds = {
    cash: id(userId, 'wallet_cash'),
    bank: id(userId, 'wallet_bank'),
    ewallet: id(userId, 'wallet_ewallet'),
  };
  const wallets: Wallet[] = [
    {
      id: walletIds.cash,
      userId,
      name: 'Dompet tunai',
      type: 'cash',
      openingBalance: 350000,
      currency: 'IDR',
      color: '#8a6a9a',
      icon: 'wallet',
      archived: false,
      sortOrder: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: walletIds.bank,
      userId,
      name: 'Rekening bank',
      type: 'bank',
      openingBalance: 4250000,
      currency: 'IDR',
      color: '#2f6f78',
      icon: 'bank',
      archived: false,
      sortOrder: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: walletIds.ewallet,
      userId,
      name: 'E-wallet',
      type: 'ewallet',
      openingBalance: 275000,
      currency: 'IDR',
      color: '#b08a5a',
      icon: 'phone',
      archived: false,
      sortOrder: 2,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const wallet of wallets) batch.set(doc(database, COLLECTIONS.wallets, wallet.id), withoutId(wallet));

  const categoryIds = new Map(DEFAULT_CATEGORIES.map((category) => [category.key, id(userId, `category_${category.key}`)]));
  const categories: Category[] = DEFAULT_CATEGORIES.map((category) => ({
    id: categoryIds.get(category.key)!,
    userId,
    name: category.name,
    type: category.type,
    icon: category.icon,
    color: category.color,
    isDefault: true,
    archived: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
  for (const category of categories) batch.set(doc(database, COLLECTIONS.categories, category.id), withoutId(category));

  const category = (key: string): string => categoryIds.get(key)!;
  const transactions: Transaction[] = [
    {
      id: id(userId, 'tx_01'),
      userId,
      type: 'income',
      amount: 8500000,
      walletId: walletIds.bank,
      toWalletId: null,
      categoryId: category('salary'),
      note: 'Gaji bulan ini',
      date: daysAgo(24),
      source: 'manual',
      description: 'Gaji bulanan',
      payment: 'Transfer',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'tx_02'),
      userId,
      type: 'expense',
      amount: 28000,
      walletId: walletIds.ewallet,
      toWalletId: null,
      categoryId: category('food'),
      note: 'Kopi dan roti',
      date: daysAgo(20),
      source: 'manual',
      description: 'Sarapan kopi',
      payment: 'QRIS',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'tx_03'),
      userId,
      type: 'expense',
      amount: 185000,
      walletId: walletIds.bank,
      toWalletId: null,
      categoryId: category('bills'),
      note: 'Internet rumah',
      date: daysAgo(18),
      source: 'manual',
      description: 'Tagihan internet',
      payment: 'Debit',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'tx_04'),
      userId,
      type: 'transfer',
      amount: 500000,
      walletId: walletIds.bank,
      toWalletId: walletIds.cash,
      categoryId: null,
      note: 'Tarik tunai',
      date: daysAgo(15),
      source: 'manual',
      description: 'Tarik tunai',
      payment: 'Transfer',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'tx_05'),
      userId,
      type: 'expense',
      amount: 42000,
      walletId: walletIds.cash,
      toWalletId: null,
      categoryId: category('transport'),
      note: 'Ojek online',
      date: daysAgo(12),
      source: 'manual',
      description: 'Transportasi kantor',
      payment: 'Cash',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'tx_06'),
      userId,
      type: 'expense',
      amount: 325000,
      walletId: walletIds.ewallet,
      toWalletId: null,
      categoryId: category('shopping'),
      note: 'Belanja bulanan',
      date: daysAgo(9),
      source: 'manual',
      description: 'Belanja kebutuhan rumah',
      payment: 'OVO',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'tx_07'),
      userId,
      type: 'expense',
      amount: 120000,
      walletId: walletIds.bank,
      toWalletId: null,
      categoryId: category('entertainment'),
      note: 'Nonton bioskop',
      date: daysAgo(6),
      source: 'manual',
      description: 'Hiburan akhir pekan',
      payment: 'QRIS',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'tx_08'),
      userId,
      type: 'income',
      amount: 450000,
      walletId: walletIds.bank,
      toWalletId: null,
      categoryId: category('other-income'),
      note: 'Proyek sampingan',
      date: daysAgo(4),
      source: 'manual',
      description: 'Proyek desain',
      payment: 'Transfer',
      legacyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const transaction of transactions) batch.set(doc(database, COLLECTIONS.transactions, transaction.id), withoutId(transaction));

  const budgets: Budget[] = [
    { id: id(userId, 'budget_food'), userId, categoryId: category('food'), monthlyLimit: 1500000, createdAt: timestamp, updatedAt: timestamp },
    { id: id(userId, 'budget_transport'), userId, categoryId: category('transport'), monthlyLimit: 600000, createdAt: timestamp, updatedAt: timestamp },
    { id: id(userId, 'budget_shopping'), userId, categoryId: category('shopping'), monthlyLimit: 800000, createdAt: timestamp, updatedAt: timestamp },
    { id: id(userId, 'budget_bills'), userId, categoryId: category('bills'), monthlyLimit: 1000000, createdAt: timestamp, updatedAt: timestamp },
  ];
  for (const budget of budgets) batch.set(doc(database, COLLECTIONS.budgets, budget.id), withoutId(budget));

  const goals: Goal[] = [
    {
      id: id(userId, 'goal_emergency'),
      userId,
      title: 'Dana darurat',
      targetAmount: 15000000,
      currentAmount: 3500000,
      deadline: daysFromNow(180),
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'goal_laptop'),
      userId,
      title: 'Laptop baru',
      targetAmount: 12000000,
      currentAmount: 4000000,
      deadline: daysFromNow(120),
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const goal of goals) batch.set(doc(database, COLLECTIONS.goals, goal.id), withoutId(goal));

  const recurringRules: RecurringRule[] = [
    {
      id: id(userId, 'recurring_salary'),
      userId,
      description: 'Gaji bulanan',
      type: 'income',
      amount: 8500000,
      walletId: walletIds.bank,
      categoryId: category('salary'),
      payment: 'Transfer',
      frequency: 'monthly',
      interval: 1,
      nextRunAt: daysFromNow(6),
      active: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'recurring_internet'),
      userId,
      description: 'Internet rumah',
      type: 'expense',
      amount: 185000,
      walletId: walletIds.bank,
      categoryId: category('bills'),
      payment: 'Debit',
      frequency: 'monthly',
      interval: 1,
      nextRunAt: daysFromNow(12),
      active: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const rule of recurringRules) batch.set(doc(database, COLLECTIONS.recurringRules, rule.id), withoutId(rule));

  const debts: Debt[] = [
    {
      id: id(userId, 'debt_01'),
      userId,
      direction: 'receivable',
      counterparty: 'Raka',
      principal: 250000,
      remaining: 250000,
      walletId: null,
      dueDate: daysFromNow(14),
      status: 'open',
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const debt of debts) batch.set(doc(database, COLLECTIONS.debts, debt.id), withoutId(debt));

  const aiMemory: AiMemory[] = [
    {
      id: id(userId, 'memory_preference'),
      userId,
      kind: 'preference',
      key: 'gaya_catat',
      value: 'Sebut nominal singkat seperti 25rb, lalu konfirmasi kategori.',
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: id(userId, 'memory_summary'),
      userId,
      kind: 'summary',
      key: 'ringkasan_bulan_ini',
      value: 'Pengeluaran terbesar ada di belanja dan tagihan. Dana darurat masih 23 persen dari target.',
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const memory of aiMemory) batch.set(doc(database, COLLECTIONS.aiMemory, memory.id), withoutId(memory));

  const aiActions: AiActionLog[] = [
    {
      id: id(userId, 'action_01'),
      userId,
      entity: 'transaction',
      operation: 'create',
      summary: 'Mencatat sarapan kopi Rp 28.000',
      before: [],
      after: [{ id: id(userId, 'tx_02'), amount: 28000, description: 'Sarapan kopi' }],
      kind: 'apply',
      originActionId: null,
      createdAt: timestamp,
      expiresAt: iso(new Date(Date.now() + 30 * DAY_MS)),
    },
  ];
  let aiActionCount = 0;
  for (const action of aiActions) {
    const reference = doc(database, COLLECTIONS.aiActionLog, action.id);
    if (!(await getDoc(reference)).exists()) {
      batch.set(reference, withoutId(action));
      aiActionCount += 1;
    }
  }

  const chatLogs: ChatLog[] = [
    {
      id: id(userId, 'chat_01'),
      userId,
      sender: 'user',
      messageText: 'Bulan ini aku boros di mana?',
      attachedWidgetType: 'none',
      widgetPayload: null,
      createdAt: timestamp,
    },
    {
      id: id(userId, 'chat_02'),
      userId,
      sender: 'ai',
      messageText: 'Pengeluaran terbesar bulan ini ada di belanja dan tagihan. Mau aku bantu susun batas yang lebih nyaman?',
      attachedWidgetType: 'chart',
      widgetPayload: { type: 'category_breakdown' },
      createdAt: timestamp,
    },
  ];
  let chatLogCount = 0;
  for (const chat of chatLogs) {
    const reference = doc(database, COLLECTIONS.chatLogs, chat.id);
    if (!(await getDoc(reference)).exists()) {
      batch.set(reference, withoutId(chat));
      chatLogCount += 1;
    }
  }

  await batch.commit();
  return {
    profileId: userId,
    wallets: wallets.length,
    categories: categories.length,
    transactions: transactions.length,
    budgets: budgets.length,
    goals: goals.length,
    recurringRules: recurringRules.length,
    debts: debts.length,
    aiMemory: aiMemory.length,
    aiActions: aiActionCount,
    chatLogs: chatLogCount,
  };
}

