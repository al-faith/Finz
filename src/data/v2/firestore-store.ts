import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type WriteBatch,
} from 'firebase/firestore';

import { localDateString } from '../../design/dates.ts';
import {
  DEFAULT_CATEGORIES,
  OPENING_BALANCE_CATEGORY_ID,
  type DefaultCategory,
} from './defaults.ts';
import {
  canArchiveSavingsWallet,
  canCloseGoal,
  deleteDeltas,
  editDeltas,
  isPositiveInteger,
  monthBounds,
  recomputeBalance,
  restoreDeltas,
  transactionDeltas,
  type WalletDelta,
} from './money.ts';
import type {
  AiActionLogInput,
  ChatMessageRecord,
  ExportData,
  WipeOptions,
  WipeProgress,
  WipeResult,
} from '../repository.ts';
import {
  COLLECTIONS,
  FINZ_SCHEMA_VERSION,
  categoryPath,
  profilePath,
  userCollectionPath,
  type BootstrapResult,
  type Budget,
  type Category,
  type Debt,
  type Goal,
  type NewCategory,
  type NewGoal,
  type NewTransaction,
  type NewWallet,
  type Profile,
  type RecurringRule,
  type SubcollectionName,
  type Transaction,
  type Wallet,
} from './models.ts';

const MAX_BATCH_WRITES = 500;
const MAX_WIPE_BATCH = 100;
const MAX_AI_LOG_WIPE_BATCH = 10;
const WIPE_COLLECTIONS: readonly SubcollectionName[] = [
  COLLECTIONS.wallets,
  COLLECTIONS.categories,
  COLLECTIONS.transactions,
  COLLECTIONS.budgets,
  COLLECTIONS.goals,
  COLLECTIONS.recurringRules,
  COLLECTIONS.debts,
];

function nowIso(): string {
  return new Date().toISOString();
}

function todayDate(): string {
  return localDateString();
}

function withoutId<T extends { id: string }>(value: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = value;
  return rest;
}

function documentData<T>(snapshot: { id: string; data: () => unknown }): T {
  return { id: snapshot.id, ...(snapshot.data() as Record<string, unknown>) } as T;
}

function categoryPayload(category: DefaultCategory, timestamp: string): Omit<Category, 'id'> {
  return {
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
  };
}

function assertTransactionInput(input: Pick<Transaction, 'type' | 'amount' | 'walletId' | 'toWalletId' | 'categoryId'>): void {
  if (!isPositiveInteger(input.amount)) throw new Error('Nominal harus bilangan bulat positif.');
  if (input.type === 'transfer') {
    if (!input.toWalletId) throw new Error('Transfer wajib punya dompet tujuan.');
    if (input.toWalletId === input.walletId) throw new Error('Dompet asal dan tujuan harus berbeda.');
    if (input.categoryId != null) throw new Error('Transfer tidak boleh punya kategori.');
    return;
  }
  if (input.toWalletId != null) throw new Error('Pemasukan dan pengeluaran tidak punya dompet tujuan.');
  if (!input.categoryId) throw new Error('Pemasukan dan pengeluaran wajib punya kategori.');
}

function newTransaction(input: NewTransaction, id: string, timestamp: string): Transaction {
  return {
    ...input,
    id,
    deletedAt: null,
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function openingBalanceTransaction(input: NewTransaction, id: string, timestamp: string): Transaction {
  return newTransaction(
    {
      ...input,
      type: 'income',
      categoryId: OPENING_BALANCE_CATEGORY_ID,
      toWalletId: null,
      note: 'Saldo awal',
      source: 'manual',
      description: 'Saldo awal',
      payment: null,
      deletedAt: null,
      version: 1,
    },
    id,
    timestamp,
  );
}

export interface CreatedGoal {
  goal: Goal;
  wallet: Wallet;
}

export class GoalHasBalanceError extends Error {
  readonly goalId: string;

  constructor(goalId: string) {
    super('Target harus bersaldo kantong nol sebelum diselesaikan, dibatalkan, atau dihapus.');
    this.name = 'GoalHasBalanceError';
    this.goalId = goalId;
  }
}

export interface MonthTransactionList {
  items: Transaction[];
  truncated: boolean;
}

export interface FinzDataStore {
  getProfile(userId: string): Promise<Profile | null>;
  ensureBootstrap(userId: string, displayName: string | null): Promise<BootstrapResult>;
  updateProfile(
    userId: string,
    patch: Partial<Pick<Profile, 'displayName' | 'aiConsentAt' | 'deletionRequestedAt'>>,
  ): Promise<Profile>;

  listWallets(userId: string): Promise<Wallet[]>;
  createWallet(userId: string, input: NewWallet): Promise<Wallet>;
  updateWallet(userId: string, id: string, patch: { name: string }): Promise<Wallet>;
  deleteWallet(userId: string, id: string): Promise<void>;

  listCategories(userId: string): Promise<Category[]>;
  createCategory(userId: string, input: { name: string; type: Category['type'] }): Promise<Category>;
  deleteCategory(userId: string, id: string): Promise<void>;
  listBudgets(userId: string): Promise<Budget[]>;
  upsertBudget(userId: string, input: { categoryId: string; monthlyLimit: number }): Promise<Budget>;
  deleteBudget(userId: string, id: string): Promise<void>;
  listGoals(userId: string): Promise<Goal[]>;
  updateGoal(userId: string, id: string, patch: Partial<NewGoal>): Promise<Goal>;
  deleteGoal(userId: string, id: string): Promise<void>;
  listRecurringRules(userId: string): Promise<RecurringRule[]>;
  listDebts(userId: string): Promise<Debt[]>;

  listTransactions(userId: string, month: string, pageSize?: number): Promise<Transaction[]>;
  listMonthTransactions(userId: string, month: string): Promise<MonthTransactionList>;
  createTransaction(userId: string, input: NewTransaction): Promise<Transaction>;
  updateTransaction(userId: string, id: string, patch: Partial<NewTransaction>): Promise<Transaction>;
  softDeleteTransaction(userId: string, id: string): Promise<void>;
  restoreTransaction(userId: string, id: string): Promise<void>;

  createGoal(userId: string, input: NewGoal): Promise<CreatedGoal>;
  depositToGoal(userId: string, goalId: string, fromWalletId: string, amount: number, date?: string): Promise<Transaction>;
  withdrawFromGoal(userId: string, goalId: string, toWalletId: string, amount: number, date?: string): Promise<Transaction>;

  recomputeBalances(userId: string): Promise<number>;
  createAiActionLog(userId: string, input: AiActionLogInput): Promise<string>;
  listChatLogs(userId: string, maxItems?: number): Promise<ChatMessageRecord[]>;
  createChatLog(userId: string, input: Omit<ChatMessageRecord, 'id' | 'createdAt'>): Promise<ChatMessageRecord>;
  clearChatLogs(userId: string): Promise<void>;
  exportAll(userId: string): Promise<ExportData>;
  wipeAllData(userId: string, options?: WipeOptions): Promise<WipeResult>;
}

export class FirestoreFinzDataStore implements FinzDataStore {
  private readonly database: Firestore;

  constructor(database: Firestore) {
    this.database = database;
  }

  private collection(userId: string, name: SubcollectionName) {
    return collection(this.database, userCollectionPath(userId, name));
  }

  private document(userId: string, name: SubcollectionName, id: string) {
    return doc(this.database, userCollectionPath(userId, name), id);
  }

  private profileDocument(userId: string) {
    return doc(this.database, profilePath(userId));
  }

  private async listActive<T>(userId: string, name: SubcollectionName): Promise<T[]> {
    const reference = this.collection(userId, name);
    const snapshot = await getDocs(query(reference, where('deletedAt', '==', null)));
    return snapshot.docs.map((item) => documentData<T>(item));
  }

  private addWalletDeltas(batch: WriteBatch, userId: string, deltas: readonly WalletDelta[], timestamp: string): void {
    for (const item of deltas) {
      if (item.delta === 0) continue;
      batch.update(this.document(userId, COLLECTIONS.wallets, item.walletId), {
        balance: increment(item.delta),
        version: increment(1),
        updatedAt: timestamp,
      });
    }
  }

  async getProfile(userId: string): Promise<Profile | null> {
    const snapshot = await getDoc(this.profileDocument(userId));
    return snapshot.exists() ? (snapshot.data() as Profile) : null;
  }

  async ensureBootstrap(userId: string, displayName: string | null): Promise<BootstrapResult> {
    const existing = await this.getProfile(userId);
    if (existing) {
      if (existing.deletionRequestedAt != null) return { kind: 'wipe-pending' };
      return { kind: 'ready', profile: existing, created: false };
    }

    const operations = 1 + DEFAULT_CATEGORIES.length;
    if (operations > MAX_BATCH_WRITES) {
      throw new Error(`Bootstrap membutuhkan ${operations} tulis, melebihi batas batch ${MAX_BATCH_WRITES}.`);
    }

    const timestamp = nowIso();
    const profileReference = this.profileDocument(userId);
    const profile: Profile = {
      displayName,
      schemaVersion: FINZ_SCHEMA_VERSION,
      aiConsentAt: null,
      deletionRequestedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const batch = writeBatch(this.database);
    batch.set(profileReference, profile);

    for (const category of DEFAULT_CATEGORIES) {
      batch.set(doc(this.database, categoryPath(userId, category.id)), categoryPayload(category, timestamp));
    }

    await batch.commit();
    return { kind: 'ready', profile, created: true };
  }

  async updateProfile(
    userId: string,
    patch: Partial<Pick<Profile, 'displayName' | 'aiConsentAt' | 'deletionRequestedAt'>>,
  ): Promise<Profile> {
    const reference = this.profileDocument(userId);
    await updateDoc(reference, { ...patch, updatedAt: nowIso() });
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) throw new Error('Profil tidak ditemukan.');
    return snapshot.data() as Profile;
  }

  listWallets(userId: string): Promise<Wallet[]> {
    return this.listActive<Wallet>(userId, COLLECTIONS.wallets);
  }

  async createWallet(userId: string, input: NewWallet): Promise<Wallet> {
    if (!Number.isSafeInteger(input.balance) || input.balance < 0) {
      throw new Error('Saldo awal dompet harus bilangan bulat nol atau positif.');
    }

    const timestamp = nowIso();
    const batch = writeBatch(this.database);
    const walletReference = doc(this.collection(userId, COLLECTIONS.wallets));
    let openingDelta = 0;

    if (input.balance > 0) {
      const openingCategory = DEFAULT_CATEGORIES.find((category) => category.id === OPENING_BALANCE_CATEGORY_ID);
      if (!openingCategory) throw new Error('Kategori saldo awal tidak ditemukan.');
      const categoryReference = doc(this.database, categoryPath(userId, OPENING_BALANCE_CATEGORY_ID));
      if (!(await getDoc(categoryReference)).exists()) {
        batch.set(categoryReference, categoryPayload(openingCategory, timestamp));
      }

      const transactionReference = doc(this.collection(userId, COLLECTIONS.transactions));
      const transaction = openingBalanceTransaction(
        {
          type: 'income',
          amount: input.balance,
          walletId: walletReference.id,
          toWalletId: null,
          categoryId: OPENING_BALANCE_CATEGORY_ID,
          note: 'Saldo awal',
          date: todayDate(),
          source: 'manual',
          description: 'Saldo awal',
          payment: null,
          deletedAt: null,
          version: 1,
        },
        transactionReference.id,
        timestamp,
      );
      openingDelta = transactionDeltas(transaction)
        .filter((item) => item.walletId === walletReference.id)
        .reduce((sum, item) => sum + item.delta, 0);
      batch.set(transactionReference, withoutId(transaction));
    }

    const wallet: Wallet = {
      ...input,
      id: walletReference.id,
      balance: openingDelta,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    batch.set(walletReference, withoutId(wallet));
    await batch.commit();
    return wallet;
  }

  async updateWallet(userId: string, id: string, patch: { name: string }): Promise<Wallet> {
    const name = patch.name.trim();
    if (name.length < 1 || name.length > 80) {
      throw new Error('Nama dompet harus 1 sampai 80 karakter.');
    }
    const reference = this.document(userId, COLLECTIONS.wallets, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) throw new Error('Dompet tidak ditemukan.');
    const existing = documentData<Wallet>(snapshot);
    if (existing.deletedAt != null) throw new Error('Dompet sudah dihapus.');
    const timestamp = nowIso();
    await updateDoc(reference, {
      name,
      version: increment(1),
      updatedAt: timestamp,
    });
    return {
      ...existing,
      name,
      version: existing.version + 1,
      updatedAt: timestamp,
    };
  }

  async deleteWallet(userId: string, id: string): Promise<void> {
    const reference = this.document(userId, COLLECTIONS.wallets, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) return;
    const wallet = documentData<Wallet>(snapshot);
    if (wallet.deletedAt != null) return;
    if (!canArchiveSavingsWallet(wallet)) {
      throw new Error('Kantong tabungan harus bersaldo nol sebelum ditutup.');
    }
    await updateDoc(reference, { deletedAt: nowIso(), version: increment(1), updatedAt: nowIso() });
  }

  listCategories(userId: string): Promise<Category[]> {
    return this.listActive<Category>(userId, COLLECTIONS.categories);
  }

  async createCategory(userId: string, input: { name: string; type: Category['type'] }): Promise<Category> {
    const name = input.name.trim();
    if (name.length < 1 || name.length > 80) {
      throw new Error('Nama kategori harus 1 sampai 80 karakter.');
    }
    const timestamp = nowIso();
    const reference = doc(this.collection(userId, COLLECTIONS.categories));
    const category: Category = {
      id: reference.id,
      name,
      type: input.type,
      icon: input.type === 'income' ? 'arrow-down' : 'receipt',
      color: input.type === 'income' ? '#2C4A7A' : '#B4432B',
      isDefault: false,
      archived: false,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await setDoc(reference, withoutId(category));
    return category;
  }

  async deleteCategory(userId: string, id: string): Promise<void> {
    if (id === OPENING_BALANCE_CATEGORY_ID) {
      throw new Error('Kategori sistem tidak bisa dihapus.');
    }
    const reference = this.document(userId, COLLECTIONS.categories, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) return;
    const category = documentData<Category>(snapshot);
    if (category.deletedAt != null) return;
    const timestamp = nowIso();
    await updateDoc(reference, { deletedAt: timestamp, version: increment(1), updatedAt: timestamp });
  }

  listBudgets(userId: string): Promise<Budget[]> {
    return this.listActive<Budget>(userId, COLLECTIONS.budgets);
  }

  async upsertBudget(
    userId: string,
    input: { categoryId: string; monthlyLimit: number },
  ): Promise<Budget> {
    if (!isPositiveInteger(input.monthlyLimit)) {
      throw new Error('Batas anggaran harus bilangan bulat lebih dari nol.');
    }
    const active = await this.listBudgets(userId);
    const existing = active.find((item) => item.categoryId === input.categoryId);
    const timestamp = nowIso();
    if (existing) {
      const reference = this.document(userId, COLLECTIONS.budgets, existing.id);
      await updateDoc(reference, {
        monthlyLimit: input.monthlyLimit,
        version: increment(1),
        updatedAt: timestamp,
      });
      return {
        ...existing,
        monthlyLimit: input.monthlyLimit,
        version: existing.version + 1,
        updatedAt: timestamp,
      };
    }
    const reference = doc(this.collection(userId, COLLECTIONS.budgets));
    const budget: Budget = {
      id: reference.id,
      categoryId: input.categoryId,
      monthlyLimit: input.monthlyLimit,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await setDoc(reference, withoutId(budget));
    return budget;
  }

  async deleteBudget(userId: string, id: string): Promise<void> {
    const reference = this.document(userId, COLLECTIONS.budgets, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) return;
    const budget = documentData<Budget>(snapshot);
    if (budget.deletedAt != null) return;
    const timestamp = nowIso();
    await updateDoc(reference, { deletedAt: timestamp, version: increment(1), updatedAt: timestamp });
  }

  listGoals(userId: string): Promise<Goal[]> {
    return this.listActive<Goal>(userId, COLLECTIONS.goals);
  }

  async updateGoal(userId: string, id: string, patch: Partial<NewGoal>): Promise<Goal> {
    const reference = this.document(userId, COLLECTIONS.goals, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) throw new Error('Target tidak ditemukan.');
    const previous = documentData<Goal>(snapshot);
    if (previous.deletedAt != null) throw new Error('Target sudah dihapus.');

    const timestamp = nowIso();
    const next: Goal = {
      ...previous,
      ...patch,
      id: previous.id,
      deletedAt: previous.deletedAt,
      version: previous.version + 1,
      createdAt: previous.createdAt,
      updatedAt: timestamp,
    };
    const closing = next.status === 'completed' || next.status === 'cancelled';
    const goalWallets = closing ? await this.listGoalWallets(userId, id) : [];
    if (closing && !canCloseGoal(next, goalWallets)) {
      throw new GoalHasBalanceError(id);
    }

    const batch = writeBatch(this.database);
    batch.update(reference, { ...withoutId(next), version: increment(1) });
    if (closing) this.softDeleteGoalWallets(batch, userId, goalWallets, timestamp);
    await batch.commit();
    return next;
  }

  async deleteGoal(userId: string, id: string): Promise<void> {
    const reference = this.document(userId, COLLECTIONS.goals, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) return;
    const goal = documentData<Goal>(snapshot);
    if (goal.deletedAt != null) return;
    const goalWallets = await this.listGoalWallets(userId, id);
    if (!canCloseGoal(goal, goalWallets)) {
      throw new GoalHasBalanceError(id);
    }

    const timestamp = nowIso();
    const batch = writeBatch(this.database);
    batch.update(reference, { deletedAt: timestamp, version: increment(1), updatedAt: timestamp });
    this.softDeleteGoalWallets(batch, userId, goalWallets, timestamp);
    await batch.commit();
  }

  listRecurringRules(userId: string): Promise<RecurringRule[]> {
    return this.listActive<RecurringRule>(userId, COLLECTIONS.recurringRules);
  }

  listDebts(userId: string): Promise<Debt[]> {
    return this.listActive<Debt>(userId, COLLECTIONS.debts);
  }

  async listTransactions(userId: string, month: string, pageSize = 50): Promise<Transaction[]> {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Bulan harus berformat YYYY-MM.');
    const { startDate, endDate } = monthBounds(`${month}-01`);
    const size = Math.min(100, Math.max(1, Math.trunc(pageSize)));
    const reference = this.collection(userId, COLLECTIONS.transactions);
    const snapshot = await getDocs(
      query(
        reference,
        where('deletedAt', '==', null),
        where('date', '>=', startDate),
        where('date', '<=', endDate),
        orderBy('date', 'desc'),
        limit(size),
      ),
    );
    return snapshot.docs.map((item) => documentData<Transaction>(item));
  }

  async listMonthTransactions(userId: string, month: string): Promise<MonthTransactionList> {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Bulan harus berformat YYYY-MM.');
    const { startDate, endDate } = monthBounds(`${month}-01`);
    const snapshot = await getDocs(
      query(
        this.collection(userId, COLLECTIONS.transactions),
        where('deletedAt', '==', null),
        where('date', '>=', startDate),
        where('date', '<=', endDate),
        orderBy('date', 'desc'),
        limit(1001),
      ),
    );
    const truncated = snapshot.size > 1000;
    return {
      items: snapshot.docs.slice(0, 1000).map((item) => documentData<Transaction>(item)),
      truncated,
    };
  }

  async createTransaction(userId: string, input: NewTransaction): Promise<Transaction> {
    assertTransactionInput(input);
    const timestamp = nowIso();
    const reference = doc(this.collection(userId, COLLECTIONS.transactions));
    const transaction = newTransaction(input, reference.id, timestamp);
    const batch = writeBatch(this.database);
    batch.set(reference, withoutId(transaction));
    this.addWalletDeltas(batch, userId, transactionDeltas(transaction), timestamp);
    await batch.commit();
    return transaction;
  }

  async updateTransaction(userId: string, id: string, patch: Partial<NewTransaction>): Promise<Transaction> {
    const reference = this.document(userId, COLLECTIONS.transactions, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) throw new Error('Transaksi tidak ditemukan.');
    const previous = documentData<Transaction>(snapshot);
    if (previous.deletedAt != null) throw new Error('Transaksi yang sudah dihapus tidak bisa diedit.');

    const timestamp = nowIso();
    const next: Transaction = {
      ...previous,
      ...patch,
      id: previous.id,
      deletedAt: previous.deletedAt,
      version: previous.version + 1,
      createdAt: previous.createdAt,
      updatedAt: timestamp,
    };
    assertTransactionInput(next);

    const batch = writeBatch(this.database);
    batch.update(reference, { ...withoutId(next), version: increment(1) });
    this.addWalletDeltas(batch, userId, editDeltas(previous, next), timestamp);
    await batch.commit();
    return next;
  }

  async softDeleteTransaction(userId: string, id: string): Promise<void> {
    const reference = this.document(userId, COLLECTIONS.transactions, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) return;
    const previous = documentData<Transaction>(snapshot);
    if (previous.deletedAt != null) return;

    const timestamp = nowIso();
    const batch = writeBatch(this.database);
    batch.update(reference, { deletedAt: timestamp, version: increment(1), updatedAt: timestamp });
    this.addWalletDeltas(batch, userId, deleteDeltas(previous), timestamp);
    await batch.commit();
  }

  async restoreTransaction(userId: string, id: string): Promise<void> {
    const reference = this.document(userId, COLLECTIONS.transactions, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) return;
    const previous = documentData<Transaction>(snapshot);
    if (previous.deletedAt == null) return;

    const timestamp = nowIso();
    const batch = writeBatch(this.database);
    batch.update(reference, { deletedAt: null, version: increment(1), updatedAt: timestamp });
    this.addWalletDeltas(batch, userId, restoreDeltas(previous), timestamp);
    await batch.commit();
  }

  async createGoal(userId: string, input: NewGoal): Promise<CreatedGoal> {
    const timestamp = nowIso();
    const goalReference = doc(this.collection(userId, COLLECTIONS.goals));
    const walletReference = doc(this.collection(userId, COLLECTIONS.wallets));
    const goal: Goal = {
      ...input,
      id: goalReference.id,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const wallet: Wallet = {
      id: walletReference.id,
      name: `Kantong ${input.title}`.slice(0, 80),
      type: 'savings',
      balance: 0,
      currency: 'IDR',
      color: '#d99a1e',
      icon: 'target',
      archived: false,
      sortOrder: 0,
      goalId: goalReference.id,
      deletedAt: null,
      version: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const batch = writeBatch(this.database);
    batch.set(goalReference, withoutId(goal));
    batch.set(walletReference, withoutId(wallet));
    await batch.commit();
    return { goal, wallet };
  }

  private softDeleteGoalWallets(
    batch: WriteBatch,
    userId: string,
    wallets: readonly Wallet[],
    timestamp: string,
  ): void {
    for (const wallet of wallets) {
      batch.update(this.document(userId, COLLECTIONS.wallets, wallet.id), {
        deletedAt: timestamp,
        version: increment(1),
        updatedAt: timestamp,
      });
    }
  }

  private async listGoalWallets(userId: string, goalId: string): Promise<Wallet[]> {
    const reference = this.collection(userId, COLLECTIONS.wallets);
    const snapshot = await getDocs(
      query(reference, where('deletedAt', '==', null), where('goalId', '==', goalId)),
    );
    return snapshot.docs
      .map((item) => documentData<Wallet>(item))
      .filter((item) => item.type === 'savings');
  }

  private async findGoalWallet(userId: string, goalId: string): Promise<Wallet> {
    const wallet = (await this.listGoalWallets(userId, goalId))[0];
    if (!wallet) throw new Error('Kantong tabungan untuk target ini tidak ditemukan.');
    return wallet;
  }

  async depositToGoal(
    userId: string,
    goalId: string,
    fromWalletId: string,
    amount: number,
    date?: string,
  ): Promise<Transaction> {
    const wallet = await this.findGoalWallet(userId, goalId);
    if (wallet.id === fromWalletId) throw new Error('Dompet asal dan kantong tujuan harus berbeda.');
    return this.createTransaction(userId, {
      type: 'transfer',
      amount,
      walletId: fromWalletId,
      toWalletId: wallet.id,
      categoryId: null,
      note: 'Setoran tabungan',
      date: date || todayDate(),
      source: 'manual',
      description: 'Setoran tabungan',
      payment: null,
      deletedAt: null,
      version: 1,
    });
  }

  async withdrawFromGoal(
    userId: string,
    goalId: string,
    toWalletId: string,
    amount: number,
    date?: string,
  ): Promise<Transaction> {
    const wallet = await this.findGoalWallet(userId, goalId);
    if (wallet.id === toWalletId) throw new Error('Kantong asal dan dompet tujuan harus berbeda.');
    if (amount > wallet.balance) throw new Error('Nominal tarik melebihi saldo tabungan.');
    return this.createTransaction(userId, {
      type: 'transfer',
      amount,
      walletId: wallet.id,
      toWalletId,
      categoryId: null,
      note: 'Tarik dari tabungan',
      date: date || todayDate(),
      source: 'manual',
      description: 'Tarik dari tabungan',
      payment: null,
      deletedAt: null,
      version: 1,
    });
  }

  private async listActiveTransactions(userId: string): Promise<Transaction[]> {
    const reference = this.collection(userId, COLLECTIONS.transactions);
    const snapshot = await getDocs(query(reference, where('deletedAt', '==', null)));
    return snapshot.docs.map((item) => documentData<Transaction>(item));
  }

  async recomputeBalances(userId: string): Promise<number> {
    const [wallets, transactions] = await Promise.all([
      this.listWallets(userId),
      this.listActiveTransactions(userId),
    ]);
    const timestamp = nowIso();
    const batch = writeBatch(this.database);
    let adjusted = 0;

    for (const wallet of wallets) {
      const expected = recomputeBalance(wallet, transactions);
      if (expected === wallet.balance) continue;
      batch.update(this.document(userId, COLLECTIONS.wallets, wallet.id), {
        balance: expected,
        version: increment(1),
        updatedAt: timestamp,
      });
      adjusted += 1;
    }

    if (adjusted > 0) await batch.commit();
    return adjusted;
  }

  async createAiActionLog(userId: string, input: AiActionLogInput): Promise<string> {
    const timestamp = nowIso();
    const expiresAt = Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const reference = doc(this.collection(userId, COLLECTIONS.aiActionLog));
    await setDoc(reference, {
      entity: input.entity,
      operation: input.operation,
      summary: input.summary.trim().slice(0, 500) || 'Aksi Sen',
      before: input.before,
      after: input.after,
      kind: input.kind,
      originActionId: input.originActionId ?? null,
      createdAt: timestamp,
      expiresAt,
    });
    return reference.id;
  }

  async listChatLogs(userId: string, maxItems = 40): Promise<ChatMessageRecord[]> {
    const snapshot = await getDocs(
      query(
        this.collection(userId, COLLECTIONS.chatLogs),
        orderBy('createdAt', 'desc'),
        limit(maxItems),
      ),
    );
    return snapshot.docs
      .map((item) => documentData<ChatMessageRecord>(item))
      .reverse();
  }

  async createChatLog(
    userId: string,
    input: Omit<ChatMessageRecord, 'id' | 'createdAt'>,
  ): Promise<ChatMessageRecord> {
    const timestamp = nowIso();
    const reference = doc(this.collection(userId, COLLECTIONS.chatLogs));
    const payload = {
      sender: input.sender,
      messageText: input.messageText.trim().slice(0, 8000) || ' ',
      attachedWidgetType: input.attachedWidgetType,
      widgetPayload: input.widgetPayload ?? null,
      createdAt: timestamp,
    };
    await setDoc(reference, payload);
    return { id: reference.id, ...payload };
  }

  async clearChatLogs(userId: string): Promise<void> {
    await this.hardDeleteAll(userId, COLLECTIONS.chatLogs, MAX_WIPE_BATCH);
  }

  async exportAll(userId: string): Promise<ExportData> {
    const [wallets, categories, transactions, budgets, goals] = await Promise.all([
      this.listActive<Wallet>(userId, COLLECTIONS.wallets),
      this.listActive<Category>(userId, COLLECTIONS.categories),
      this.listActive<Transaction>(userId, COLLECTIONS.transactions),
      this.listActive<Budget>(userId, COLLECTIONS.budgets),
      this.listActive<Goal>(userId, COLLECTIONS.goals),
    ]);
    return { wallets, categories, transactions, budgets, goals };
  }

  private async hardDeleteAll(
    userId: string,
    name: SubcollectionName,
    batchSize: number,
  ): Promise<void> {
    const snapshot = await getDocs(this.collection(userId, name));
    let batch = writeBatch(this.database);
    let operations = 0;
    for (const item of snapshot.docs) {
      batch.delete(item.ref);
      operations += 1;
      if (operations >= batchSize) {
        await batch.commit();
        batch = writeBatch(this.database);
        operations = 0;
      }
    }
    if (operations > 0) await batch.commit();
  }

  async wipeAllData(userId: string, options?: WipeOptions): Promise<WipeResult> {
    const totalSteps = 1 + WIPE_COLLECTIONS.length + 2 + 1 + 1 + 1;
    let completed = 0;
    const report = (stage: string): void => {
      const progress: WipeProgress = { stage, percent: Math.round((completed / totalSteps) * 100) };
      options?.onProgress?.(progress);
    };
    const timestamp = nowIso();
    const profileReference = this.profileDocument(userId);
    const profileSnapshot = await getDoc(profileReference);

    if (profileSnapshot.exists()) {
      const profile = profileSnapshot.data() as Profile;
      if (profile.deletionRequestedAt == null) {
        await updateDoc(profileReference, { deletionRequestedAt: timestamp, updatedAt: timestamp });
      }
    }
    completed += 1;
    report('Menandai permintaan penghapusan');

    for (const name of WIPE_COLLECTIONS) {
      const snapshot = await getDocs(this.collection(userId, name));
      let batch = writeBatch(this.database);
      let operations = 0;
      for (const item of snapshot.docs) {
        const data = item.data() as { deletedAt?: string | null };
        if (data.deletedAt != null) continue;
        batch.update(item.ref, { deletedAt: timestamp, version: increment(1), updatedAt: timestamp });
        operations += 1;
        if (operations >= MAX_WIPE_BATCH) {
          await batch.commit();
          batch = writeBatch(this.database);
          operations = 0;
        }
      }
      if (operations > 0) await batch.commit();
      await this.hardDeleteAll(userId, name, MAX_WIPE_BATCH);
      completed += 1;
      report(`Menghapus ${name}`);
    }

    for (const name of [COLLECTIONS.aiMemory, COLLECTIONS.chatLogs] as const) {
      await this.hardDeleteAll(userId, name, MAX_WIPE_BATCH);
      completed += 1;
      report(`Menghapus ${name}`);
    }

    await this.hardDeleteAll(userId, COLLECTIONS.aiActionLog, MAX_AI_LOG_WIPE_BATCH);
    completed += 1;
    report('Menghapus log aksi AI');

    if ((await getDoc(profileReference)).exists()) {
      await deleteDoc(profileReference);
    }
    completed += 1;
    report('Menghapus profil');

    try {
      if (typeof window !== 'undefined') {
        const { deleteUser, getAuth } = await import('firebase/auth');
        const current = getAuth().currentUser;
        if (!current) throw new Error('Pengguna login tidak ditemukan.');
        await deleteUser(current);
      } else {
        throw new Error('Akun login hanya bisa dihapus dari browser.');
      }
      completed += 1;
      report('Selesai');
      return { kind: 'done' };
    } catch {
      completed += 1;
      report('Selesai');
      return {
        kind: 'akun-login-tersisa',
        message: 'Data sudah dihapus. Akun login belum bisa dihapus; masuk lagi untuk menuntaskannya.',
      };
    }
  }
}

export function createFirestoreFinzDataStore(database: Firestore): FirestoreFinzDataStore {
  return new FirestoreFinzDataStore(database);
}
