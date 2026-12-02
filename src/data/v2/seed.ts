import { doc, getDoc, writeBatch, type Firestore, type WriteBatch } from 'firebase/firestore';

import { localDateString } from '../../design/dates.ts';
import { DEFAULT_CATEGORIES, OPENING_BALANCE_CATEGORY_ID } from './defaults.ts';
import {
  COLLECTIONS,
  FINZ_SCHEMA_VERSION,
  type Budget,
  type Category,
  type Goal,
  type Profile,
  type Transaction,
  type Wallet,
} from './models.ts';

const IDS = {
  walletCash: 'wallet_cash',
  walletBank: 'wallet_bank',
  walletEwallet: 'wallet_ewallet',
  walletGoalEmergency: 'wallet_goal_emergency',
  walletGoalLaptop: 'wallet_goal_laptop',
  goalEmergency: 'goal_emergency',
  goalLaptop: 'goal_laptop',
  budgetFood: 'budget_food',
  openingCash: 'tx_opening_cash',
  openingBank: 'tx_opening_bank',
  openingEwallet: 'tx_opening_ewallet',
  savingsEmergency: 'tx_savings_emergency',
  savingsLaptop: 'tx_savings_laptop',
  tx01: 'tx_01',
  tx02: 'tx_02',
  tx03: 'tx_03',
  tx04: 'tx_04',
  tx05: 'tx_05',
  tx06: 'tx_06',
  tx07: 'tx_07',
  tx08: 'tx_08',
} as const;

function iso(value: Date): string {
  return value.toISOString();
}

function dateOnly(value: Date): string {
  return localDateString(value);
}

function daysFromNow(days: number): string {
  const value = new Date();
  value.setDate(value.getDate() + days);
  return dateOnly(value);
}

function currentMonthDate(daysAgo: number): string {
  const now = new Date();
  const day = Math.max(1, now.getDate() - daysAgo);
  return dateOnly(new Date(now.getFullYear(), now.getMonth(), day));
}

function previousMonthDate(day: number): string {
  const now = new Date();
  return dateOnly(new Date(now.getFullYear(), now.getMonth() - 1, day));
}

function withoutId<T extends { id: string }>(value: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = value;
  return rest;
}

async function setIfMissing(
  database: Firestore,
  batch: WriteBatch,
  path: string[],
  data: Record<string, unknown> | object,
): Promise<boolean> {
  const reference = doc(database, path.join('/'));
  if ((await getDoc(reference)).exists()) return false;
  batch.set(reference, data);
  return true;
}

export interface DemoSeedResult {
  profileId: string;
  wallets: number;
  categories: number;
  transactions: number;
  budgets: number;
  goals: number;
}

export async function seedDemoData(database: Firestore, userId: string, displayName: string | null): Promise<DemoSeedResult> {
  const batch = writeBatch(database);
  const timestamp = iso(new Date());
  let writes = 0;
  const profile: Profile = {
    displayName: displayName ?? 'Sahabat',
    schemaVersion: FINZ_SCHEMA_VERSION,
    aiConsentAt: timestamp,
    deletionRequestedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  if (await setIfMissing(database, batch, ['users', userId], profile)) writes += 1;

  const wallets: Wallet[] = [
    {
      id: IDS.walletCash,
      name: 'Dompet tunai',
      type: 'cash',
      balance: 808_000,
      currency: 'IDR',
      color: '#8a6a9a',
      icon: 'wallet',
      archived: false,
      sortOrder: 0,
      goalId: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.walletBank,
      name: 'Rekening bank',
      type: 'bank',
      balance: 10_645_000,
      currency: 'IDR',
      color: '#2f6f78',
      icon: 'bank',
      archived: false,
      sortOrder: 1,
      goalId: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.walletEwallet,
      name: 'E-wallet',
      type: 'ewallet',
      balance: 147_000,
      currency: 'IDR',
      color: '#b08a5a',
      icon: 'phone',
      archived: false,
      sortOrder: 2,
      goalId: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.walletGoalEmergency,
      name: 'Kantong dana darurat',
      type: 'savings',
      balance: 3_500_000,
      currency: 'IDR',
      color: '#d99a1e',
      icon: 'target',
      archived: false,
      sortOrder: 3,
      goalId: IDS.goalEmergency,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.walletGoalLaptop,
      name: 'Kantong laptop',
      type: 'savings',
      balance: 4_000_000,
      currency: 'IDR',
      color: '#b4432b',
      icon: 'target',
      archived: false,
      sortOrder: 4,
      goalId: IDS.goalLaptop,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const wallet of wallets) {
    if (await setIfMissing(database, batch, ['users', userId, COLLECTIONS.wallets, wallet.id], withoutId(wallet))) writes += 1;
  }

  const categories: Category[] = DEFAULT_CATEGORIES.map((category) => ({
    id: category.id,
    name: category.name,
    type: category.type,
    icon: category.icon,
    color: category.color,
    isDefault: true,
    archived: false,
    deletedAt: null,
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
  for (const category of categories) {
    if (await setIfMissing(database, batch, ['users', userId, COLLECTIONS.categories, category.id], withoutId(category))) writes += 1;
  }

  const transactions: Transaction[] = [
    {
      id: IDS.openingCash,
      type: 'income',
      amount: 350_000,
      walletId: IDS.walletCash,
      toWalletId: null,
      categoryId: OPENING_BALANCE_CATEGORY_ID,
      note: 'Saldo awal',
      date: previousMonthDate(15),
      source: 'manual',
      description: 'Saldo awal dompet tunai',
      payment: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.openingBank,
      type: 'income',
      amount: 10_000_000,
      walletId: IDS.walletBank,
      toWalletId: null,
      categoryId: OPENING_BALANCE_CATEGORY_ID,
      note: 'Saldo awal',
      date: previousMonthDate(15),
      source: 'manual',
      description: 'Saldo awal rekening bank',
      payment: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.openingEwallet,
      type: 'income',
      amount: 500_000,
      walletId: IDS.walletEwallet,
      toWalletId: null,
      categoryId: OPENING_BALANCE_CATEGORY_ID,
      note: 'Saldo awal',
      date: previousMonthDate(15),
      source: 'manual',
      description: 'Saldo awal e-wallet',
      payment: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.savingsEmergency,
      type: 'transfer',
      amount: 3_500_000,
      walletId: IDS.walletBank,
      toWalletId: IDS.walletGoalEmergency,
      categoryId: null,
      note: 'Setoran dana darurat',
      date: previousMonthDate(20),
      source: 'manual',
      description: 'Setoran dana darurat',
      payment: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.savingsLaptop,
      type: 'transfer',
      amount: 4_000_000,
      walletId: IDS.walletBank,
      toWalletId: IDS.walletGoalLaptop,
      categoryId: null,
      note: 'Setoran laptop',
      date: previousMonthDate(20),
      source: 'manual',
      description: 'Setoran laptop baru',
      payment: null,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx01,
      type: 'income',
      amount: 8_500_000,
      walletId: IDS.walletBank,
      toWalletId: null,
      categoryId: 'category_salary',
      note: 'Gaji bulan ini',
      date: currentMonthDate(7),
      source: 'manual',
      description: 'Gaji bulanan',
      payment: 'Transfer',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx02,
      type: 'expense',
      amount: 28_000,
      walletId: IDS.walletEwallet,
      toWalletId: null,
      categoryId: 'category_food',
      note: 'Kopi dan roti',
      date: currentMonthDate(6),
      source: 'manual',
      description: 'Sarapan kopi',
      payment: 'QRIS',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx03,
      type: 'expense',
      amount: 185_000,
      walletId: IDS.walletBank,
      toWalletId: null,
      categoryId: 'category_bills',
      note: 'Internet rumah',
      date: currentMonthDate(5),
      source: 'manual',
      description: 'Tagihan internet',
      payment: 'Debit',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx04,
      type: 'transfer',
      amount: 500_000,
      walletId: IDS.walletBank,
      toWalletId: IDS.walletCash,
      categoryId: null,
      note: 'Tarik tunai',
      date: currentMonthDate(4),
      source: 'manual',
      description: 'Tarik tunai',
      payment: 'Transfer',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx05,
      type: 'expense',
      amount: 42_000,
      walletId: IDS.walletCash,
      toWalletId: null,
      categoryId: 'category_transport',
      note: 'Ojek online',
      date: currentMonthDate(3),
      source: 'manual',
      description: 'Transportasi kantor',
      payment: 'Cash',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx06,
      type: 'expense',
      amount: 325_000,
      walletId: IDS.walletEwallet,
      toWalletId: null,
      categoryId: 'category_shopping',
      note: 'Belanja bulanan',
      date: currentMonthDate(2),
      source: 'manual',
      description: 'Belanja kebutuhan rumah',
      payment: 'OVO',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx07,
      type: 'expense',
      amount: 120_000,
      walletId: IDS.walletBank,
      toWalletId: null,
      categoryId: 'category_entertainment',
      note: 'Nonton bioskop',
      date: currentMonthDate(1),
      source: 'manual',
      description: 'Hiburan akhir pekan',
      payment: 'QRIS',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.tx08,
      type: 'income',
      amount: 450_000,
      walletId: IDS.walletBank,
      toWalletId: null,
      categoryId: 'category_other-income',
      note: 'Proyek sampingan',
      date: currentMonthDate(0),
      source: 'manual',
      description: 'Proyek desain',
      payment: 'Transfer',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const transaction of transactions) {
    if (await setIfMissing(database, batch, ['users', userId, COLLECTIONS.transactions, transaction.id], withoutId(transaction))) writes += 1;
  }

  const budgets: Budget[] = [
    {
      id: IDS.budgetFood,
      categoryId: 'category_food',
      monthlyLimit: 1_500_000,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const budget of budgets) {
    if (await setIfMissing(database, batch, ['users', userId, COLLECTIONS.budgets, budget.id], withoutId(budget))) writes += 1;
  }

  const goals: Goal[] = [
    {
      id: IDS.goalEmergency,
      title: 'Dana darurat',
      targetAmount: 15_000_000,
      deadline: daysFromNow(180),
      status: 'active',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: IDS.goalLaptop,
      title: 'Laptop baru',
      targetAmount: 12_000_000,
      deadline: daysFromNow(120),
      status: 'active',
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  for (const goal of goals) {
    if (await setIfMissing(database, batch, ['users', userId, COLLECTIONS.goals, goal.id], withoutId(goal))) writes += 1;
  }

  if (writes > 0) await batch.commit();

  return {
    profileId: userId,
    wallets: wallets.length,
    categories: categories.length,
    transactions: transactions.length,
    budgets: budgets.length,
    goals: goals.length,
  };
}
