import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  setDoc,
  updateDoc,
  where,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';

import { DEFAULT_WALLETS, defaultCategoryInputs } from './defaults.ts';
import {
  COLLECTIONS,
  FINZ_SCHEMA_VERSION,
  type AiActionLog,
  type AiMemory,
  type AiMemoryKind,
  type Budget,
  type BootstrapResult,
  type Category,
  type ChatLog,
  type Debt,
  type Goal,
  type NewAiActionLog,
  type NewAiMemory,
  type NewBudget,
  type NewCategory,
  type NewChatLog,
  type NewDebt,
  type NewGoal,
  type NewRecurringRule,
  type NewTransaction,
  type NewWallet,
  type Profile,
  type RecurringRule,
  type SubcollectionName,
  type Transaction,
  type TransactionFilters,
  type Wallet,
} from './models.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const AI_ACTION_TTL_DAYS = 30;

type SoftOwned = {
  id: string;
  deletedAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};

function nowIso(): string {
  return new Date().toISOString();
}

function sortByDateDesc<T extends { date: string }>(rows: T[]): T[] {
  return rows.sort((left, right) => right.date.localeCompare(left.date));
}

function sortByCreatedDesc<T extends { createdAt: string }>(rows: T[]): T[] {
  return rows.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function documentData<T>(snapshot: { id: string; data: () => unknown }): T {
  return { id: snapshot.id, ...(snapshot.data() as Record<string, unknown>) } as T;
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
  updateWallet(userId: string, id: string, patch: Partial<NewWallet>): Promise<Wallet>;
  deleteWallet(userId: string, id: string): Promise<void>;

  listCategories(userId: string): Promise<Category[]>;
  createCategory(userId: string, input: NewCategory): Promise<Category>;
  updateCategory(userId: string, id: string, patch: Partial<NewCategory>): Promise<Category>;
  deleteCategory(userId: string, id: string): Promise<void>;

  listTransactions(userId: string, filters?: TransactionFilters): Promise<Transaction[]>;
  createTransaction(userId: string, input: NewTransaction): Promise<Transaction>;
  updateTransaction(userId: string, id: string, patch: Partial<NewTransaction>): Promise<Transaction>;
  deleteTransaction(userId: string, id: string): Promise<void>;

  listBudgets(userId: string): Promise<Budget[]>;
  createBudget(userId: string, input: NewBudget): Promise<Budget>;
  updateBudget(userId: string, id: string, patch: Partial<NewBudget>): Promise<Budget>;
  deleteBudget(userId: string, id: string): Promise<void>;

  listGoals(userId: string): Promise<Goal[]>;
  createGoal(userId: string, input: NewGoal): Promise<Goal>;
  updateGoal(userId: string, id: string, patch: Partial<NewGoal>): Promise<Goal>;
  deleteGoal(userId: string, id: string): Promise<void>;

  listRecurringRules(userId: string): Promise<RecurringRule[]>;
  createRecurringRule(userId: string, input: NewRecurringRule): Promise<RecurringRule>;
  updateRecurringRule(userId: string, id: string, patch: Partial<NewRecurringRule>): Promise<RecurringRule>;
  deleteRecurringRule(userId: string, id: string): Promise<void>;

  listDebts(userId: string): Promise<Debt[]>;
  createDebt(userId: string, input: NewDebt): Promise<Debt>;
  updateDebt(userId: string, id: string, patch: Partial<NewDebt>): Promise<Debt>;
  deleteDebt(userId: string, id: string): Promise<void>;

  listAiMemory(userId: string): Promise<AiMemory[]>;
  createAiMemory(userId: string, input: NewAiMemory): Promise<AiMemory>;
  updateAiMemory(userId: string, id: string, patch: Partial<NewAiMemory>): Promise<AiMemory>;
  deleteAiMemory(userId: string, id: string): Promise<void>;

  listAiActions(userId: string, limit?: number): Promise<AiActionLog[]>;
  appendAiAction(userId: string, input: NewAiActionLog): Promise<AiActionLog>;

  listChatLogs(userId: string, limit?: number): Promise<ChatLog[]>;
  appendChatLog(userId: string, input: NewChatLog): Promise<ChatLog>;
  deleteChatLog(userId: string, id: string): Promise<void>;
}

export class FirestoreFinzDataStore implements FinzDataStore {
  private readonly database: Firestore;

  constructor(database: Firestore) {
    this.database = database;
  }

  private collection(userId: string, name: SubcollectionName) {
    return collection(this.database, 'users', userId, name);
  }

  private document(userId: string, name: SubcollectionName, id: string) {
    return doc(this.database, 'users', userId, name, id);
  }

  private profileDocument(userId: string) {
    return doc(this.database, 'users', userId);
  }

  private async listOwned<T>(userId: string, name: SubcollectionName): Promise<T[]> {
    const reference = this.collection(userId, name);
    const snapshot = await getDocs(query(reference, where('deletedAt', '==', null)));
    return snapshot.docs.map((item) => documentData<T>(item));
  }

  private async listPlain<T>(userId: string, name: SubcollectionName): Promise<T[]> {
    const snapshot = await getDocs(this.collection(userId, name));
    return snapshot.docs.map((item) => documentData<T>(item));
  }

  private async createOwned<T extends SoftOwned, I extends object>(
    userId: string,
    name: SubcollectionName,
    input: I,
  ): Promise<T> {
    const reference = doc(this.collection(userId, name));
    const timestamp = nowIso();
    const payload = { ...input, deletedAt: null, version: 1, createdAt: timestamp, updatedAt: timestamp };
    await setDoc(reference, payload);
    return { id: reference.id, ...payload } as unknown as T;
  }

  private async updateOwned<T extends SoftOwned>(
    userId: string,
    name: SubcollectionName,
    id: string,
    patch: object,
  ): Promise<T> {
    const reference = this.document(userId, name, id);
    await updateDoc(reference, { ...patch, version: increment(1), updatedAt: nowIso() });
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) throw new Error('Data tidak ditemukan setelah diperbarui.');
    return documentData<T>(snapshot);
  }

  private async softDeleteOwned(userId: string, name: SubcollectionName, id: string): Promise<void> {
    const reference = this.document(userId, name, id);
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) return;
    const current = snapshot.data() as { deletedAt?: string | null };
    if (current.deletedAt != null) return;
    await updateDoc(reference, { deletedAt: nowIso(), version: increment(1), updatedAt: nowIso() });
  }

  async getProfile(userId: string): Promise<Profile | null> {
    const snapshot = await getDoc(this.profileDocument(userId));
    return snapshot.exists() ? (snapshot.data() as Profile) : null;
  }

  async ensureBootstrap(userId: string, displayName: string | null): Promise<BootstrapResult> {
    const existingProfile = await this.getProfile(userId);
    const profile = existingProfile ?? (await this.createProfile(userId, displayName));

    let wallets = await this.listWallets(userId);
    if (wallets.length === 0) {
      await this.createWallet(userId, DEFAULT_WALLETS[0]);
      wallets = await this.listWallets(userId);
    }

    let categories = await this.listCategories(userId);
    if (categories.length === 0) {
      await Promise.all(defaultCategoryInputs().map((category) => this.createCategory(userId, category)));
      categories = await this.listCategories(userId);
    }

    return { profile, wallets, categories };
  }

  private async createProfile(userId: string, displayName: string | null): Promise<Profile> {
    const timestamp = nowIso();
    const profile: Profile = {
      displayName,
      schemaVersion: FINZ_SCHEMA_VERSION,
      aiConsentAt: null,
      deletionRequestedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await setDoc(this.profileDocument(userId), profile);
    return profile;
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
    return this.listOwned<Wallet>(userId, COLLECTIONS.wallets);
  }

  createWallet(userId: string, input: NewWallet): Promise<Wallet> {
    return this.createOwned<Wallet, NewWallet>(userId, COLLECTIONS.wallets, input);
  }

  updateWallet(userId: string, id: string, patch: Partial<NewWallet>): Promise<Wallet> {
    return this.updateOwned<Wallet>(userId, COLLECTIONS.wallets, id, patch);
  }

  deleteWallet(userId: string, id: string): Promise<void> {
    return this.softDeleteOwned(userId, COLLECTIONS.wallets, id);
  }

  listCategories(userId: string): Promise<Category[]> {
    return this.listOwned<Category>(userId, COLLECTIONS.categories);
  }

  createCategory(userId: string, input: NewCategory): Promise<Category> {
    return this.createOwned<Category, NewCategory>(userId, COLLECTIONS.categories, input);
  }

  updateCategory(userId: string, id: string, patch: Partial<NewCategory>): Promise<Category> {
    return this.updateOwned<Category>(userId, COLLECTIONS.categories, id, patch);
  }

  deleteCategory(userId: string, id: string): Promise<void> {
    return this.softDeleteOwned(userId, COLLECTIONS.categories, id);
  }

  async listTransactions(userId: string, filters: TransactionFilters = {}): Promise<Transaction[]> {
    const rows = await this.listOwned<Transaction>(userId, COLLECTIONS.transactions);
    const needle = filters.search?.trim().toLowerCase();
    const filtered = rows.filter((item) => {
      if (filters.startDate && item.date < filters.startDate) return false;
      if (filters.endDate && item.date > filters.endDate) return false;
      if (filters.categoryId && item.categoryId !== filters.categoryId) return false;
      if (filters.walletId && item.walletId !== filters.walletId && item.toWalletId !== filters.walletId) return false;
      if (filters.type && item.type !== filters.type) return false;
      if (needle && !`${item.description} ${item.note ?? ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    const sorted = sortByDateDesc(filtered);
    return filters.limit ? sorted.slice(0, filters.limit) : sorted;
  }

  createTransaction(userId: string, input: NewTransaction): Promise<Transaction> {
    return this.createOwned<Transaction, NewTransaction>(userId, COLLECTIONS.transactions, input);
  }

  updateTransaction(userId: string, id: string, patch: Partial<NewTransaction>): Promise<Transaction> {
    return this.updateOwned<Transaction>(userId, COLLECTIONS.transactions, id, patch);
  }

  deleteTransaction(userId: string, id: string): Promise<void> {
    return this.softDeleteOwned(userId, COLLECTIONS.transactions, id);
  }

  listBudgets(userId: string): Promise<Budget[]> {
    return this.listOwned<Budget>(userId, COLLECTIONS.budgets);
  }

  createBudget(userId: string, input: NewBudget): Promise<Budget> {
    return this.createOwned<Budget, NewBudget>(userId, COLLECTIONS.budgets, input);
  }

  updateBudget(userId: string, id: string, patch: Partial<NewBudget>): Promise<Budget> {
    return this.updateOwned<Budget>(userId, COLLECTIONS.budgets, id, patch);
  }

  deleteBudget(userId: string, id: string): Promise<void> {
    return this.softDeleteOwned(userId, COLLECTIONS.budgets, id);
  }

  listGoals(userId: string): Promise<Goal[]> {
    return this.listOwned<Goal>(userId, COLLECTIONS.goals);
  }

  createGoal(userId: string, input: NewGoal): Promise<Goal> {
    return this.createOwned<Goal, NewGoal>(userId, COLLECTIONS.goals, input);
  }

  updateGoal(userId: string, id: string, patch: Partial<NewGoal>): Promise<Goal> {
    return this.updateOwned<Goal>(userId, COLLECTIONS.goals, id, patch);
  }

  deleteGoal(userId: string, id: string): Promise<void> {
    return this.softDeleteOwned(userId, COLLECTIONS.goals, id);
  }

  listRecurringRules(userId: string): Promise<RecurringRule[]> {
    return this.listOwned<RecurringRule>(userId, COLLECTIONS.recurringRules);
  }

  createRecurringRule(userId: string, input: NewRecurringRule): Promise<RecurringRule> {
    return this.createOwned<RecurringRule, NewRecurringRule>(userId, COLLECTIONS.recurringRules, input);
  }

  updateRecurringRule(userId: string, id: string, patch: Partial<NewRecurringRule>): Promise<RecurringRule> {
    return this.updateOwned<RecurringRule>(userId, COLLECTIONS.recurringRules, id, patch);
  }

  deleteRecurringRule(userId: string, id: string): Promise<void> {
    return this.softDeleteOwned(userId, COLLECTIONS.recurringRules, id);
  }

  listDebts(userId: string): Promise<Debt[]> {
    return this.listOwned<Debt>(userId, COLLECTIONS.debts);
  }

  createDebt(userId: string, input: NewDebt): Promise<Debt> {
    return this.createOwned<Debt, NewDebt>(userId, COLLECTIONS.debts, input);
  }

  updateDebt(userId: string, id: string, patch: Partial<NewDebt>): Promise<Debt> {
    return this.updateOwned<Debt>(userId, COLLECTIONS.debts, id, patch);
  }

  deleteDebt(userId: string, id: string): Promise<void> {
    return this.softDeleteOwned(userId, COLLECTIONS.debts, id);
  }

  listAiMemory(userId: string): Promise<AiMemory[]> {
    return this.listPlain<AiMemory>(userId, COLLECTIONS.aiMemory);
  }

  async createAiMemory(userId: string, input: NewAiMemory): Promise<AiMemory> {
    const reference = doc(this.collection(userId, COLLECTIONS.aiMemory));
    const timestamp = nowIso();
    const payload = { ...input, createdAt: timestamp, updatedAt: timestamp };
    await setDoc(reference, payload);
    return { id: reference.id, ...payload };
  }

  async updateAiMemory(userId: string, id: string, patch: Partial<NewAiMemory>): Promise<AiMemory> {
    const reference = this.document(userId, COLLECTIONS.aiMemory, id);
    await updateDoc(reference, { ...patch, updatedAt: nowIso() });
    const snapshot = await getDoc(reference);
    if (!snapshot.exists()) throw new Error('Memori tidak ditemukan setelah diperbarui.');
    return documentData<AiMemory>(snapshot);
  }

  deleteAiMemory(userId: string, id: string): Promise<void> {
    return deleteDoc(this.document(userId, COLLECTIONS.aiMemory, id));
  }

  async listAiActions(userId: string, limit = 50): Promise<AiActionLog[]> {
    const rows = sortByCreatedDesc(await this.listPlain<AiActionLog>(userId, COLLECTIONS.aiActionLog));
    return rows.slice(0, Math.max(0, limit));
  }

  async appendAiAction(userId: string, input: NewAiActionLog): Promise<AiActionLog> {
    const createdAt = input.createdAt ?? nowIso();
    const expiresAt =
      input.expiresAt ?? Timestamp.fromMillis(new Date(createdAt).getTime() + AI_ACTION_TTL_DAYS * DAY_MS);
    const reference = doc(this.collection(userId, COLLECTIONS.aiActionLog));
    const payload = { ...input, createdAt, expiresAt };
    await setDoc(reference, payload);
    return { id: reference.id, ...payload } as AiActionLog;
  }

  async listChatLogs(userId: string, limit = 100): Promise<ChatLog[]> {
    const rows = sortByCreatedDesc(await this.listPlain<ChatLog>(userId, COLLECTIONS.chatLogs));
    return rows.slice(0, Math.max(0, limit));
  }

  async appendChatLog(userId: string, input: NewChatLog): Promise<ChatLog> {
    const reference = doc(this.collection(userId, COLLECTIONS.chatLogs));
    const payload = { ...input, createdAt: input.createdAt ?? nowIso() };
    await setDoc(reference, payload);
    return { id: reference.id, ...payload };
  }

  deleteChatLog(userId: string, id: string): Promise<void> {
    return deleteDoc(this.document(userId, COLLECTIONS.chatLogs, id));
  }
}

export function createFirestoreFinzDataStore(database: Firestore): FirestoreFinzDataStore {
  return new FirestoreFinzDataStore(database);
}

export type { AiMemoryKind };
