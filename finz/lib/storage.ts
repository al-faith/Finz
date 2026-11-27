import {
  PAYMENT_METHODS,
  TRANSACTION_CATEGORIES,
  isValidCategory,
  isValidPayment,
  validateTransaction,
  type NewTransaction,
  type PaymentMethod,
  type TransactionCategory,
  type TransactionRecord,
  type TransactionType,
} from "./db-schema.ts";

/** Contract storage async so it can be replaced by Supabase or SQLite without changing callers. */
export const FINZ_STORAGE_KEY = "finz.storage.v1";
export const FINZ_STORAGE_VERSION = 1;

export type GoalStatus = "active" | "completed" | "paused" | "cancelled";
export type ChatSender = "user" | "ai";
export type AttachedWidgetType = "none" | "table" | "chart" | "transaction_card";

export interface StoredTransaction extends TransactionRecord { userId: string; }
export interface CategoryRecord { id: string; userId: string; name: TransactionCategory; type: TransactionType; icon: string; monthlyBudgetLimit: number | null; createdAt: string; updatedAt: string; }
export interface GoalRecord { id: string; userId: string; title: string; targetAmount: number; currentAmount: number; deadline: string | null; status: GoalStatus; createdAt: string; updatedAt: string; }
export interface ChatLogRecord { id: string; userId: string; sender: ChatSender; messageText: string; attachedWidgetType: AttachedWidgetType; widgetPayload: unknown | null; timestamp: string; }

export type AiActionEntity = "transaction" | "category" | "goal";
export type AiActionOperation = "create" | "update" | "delete";
export type AiActionSnapshot = StoredTransaction | CategoryRecord | GoalRecord;
export type AiActionStatus = "applied" | "undone";
/** Immutable audit trail for every mutation performed by an AI tool call. */
export interface AiActionLogRecord {
  id: string;
  userId: string;
  entity: AiActionEntity;
  operation: AiActionOperation;
  summary: string;
  before: AiActionSnapshot[];
  after: AiActionSnapshot[];
  status: AiActionStatus;
  createdAt: string;
  undoneAt: string | null;
}
export interface FinzStorageState { version: number; transactions: StoredTransaction[]; categories: CategoryRecord[]; goals: GoalRecord[]; chatLogs: ChatLogRecord[]; aiActionLog: AiActionLogRecord[]; }
export interface TransactionFilters { startDate?: string; endDate?: string; category?: TransactionCategory; type?: TransactionType; payment?: PaymentMethod; search?: string; limit?: number; }
export interface CreateTransactionInput extends NewTransaction { userId?: string; }
export interface UpdateTransactionInput { occurredAt?: string; description?: string; category?: TransactionCategory; payment?: PaymentMethod; type?: TransactionType; amount?: number; note?: string | null; }

export interface FinzStorageAdapter {
  getState(): Promise<FinzStorageState>;
  listTransactions(userId: string, filters?: TransactionFilters): Promise<StoredTransaction[]>;
  createTransactions(userId: string, items: CreateTransactionInput[]): Promise<StoredTransaction[]>;
  updateTransaction(userId: string, id: number, patch: UpdateTransactionInput): Promise<StoredTransaction | null>;
  deleteTransaction(userId: string, id: number): Promise<boolean>;
  listCategories(userId: string): Promise<CategoryRecord[]>;
  ensureDefaultCategories(userId: string): Promise<CategoryRecord[]>;
  upsertCategory(userId: string, category: Omit<CategoryRecord, "id" | "userId" | "createdAt" | "updatedAt">): Promise<CategoryRecord>;
  listGoals(userId: string): Promise<GoalRecord[]>;
  createGoal(userId: string, goal: Omit<GoalRecord, "id" | "userId" | "createdAt" | "updatedAt">): Promise<GoalRecord>;
  updateGoal(userId: string, id: string, patch: Partial<Omit<GoalRecord, "id" | "userId" | "createdAt" | "updatedAt">>): Promise<GoalRecord | null>;
  deleteGoal(userId: string, id: string): Promise<boolean>;
  deleteCategory(userId: string, id: string): Promise<boolean>;
  appendChatLog(userId: string, entry: Omit<ChatLogRecord, "id" | "userId" | "timestamp"> & { timestamp?: string }): Promise<ChatLogRecord>;
  listChatLogs(userId: string, limit?: number): Promise<ChatLogRecord[]>;
  appendAiAction(userId: string, entry: Omit<AiActionLogRecord, "id" | "userId" | "createdAt" | "undoneAt" | "status"> & { status?: AiActionStatus }): Promise<AiActionLogRecord>;
  listAiActions(userId: string, limit?: number): Promise<AiActionLogRecord[]>;
  markAiActionUndone(userId: string, id: string): Promise<AiActionLogRecord | null>;
}

export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void; }

const CATEGORY_ICONS: Record<TransactionCategory, string> = { "Makan & Minum": "☕", Transportasi: "◈", Belanja: "🛍", Hiburan: "◉", Tagihan: "◌", Gaji: "✦", "Penghasilan lain": "✦", Lainnya: "●" };
const MAX_AI_ACTIONS = 100;

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
  removeItem(key: string): void { this.values.delete(key); }
}

function resolveStorage(storage?: StorageLike): StorageLike {
  if (storage) return storage;
  try { const candidate = globalThis.localStorage as StorageLike | undefined; if (candidate) return candidate; } catch { /* private mode / SSR */ }
  return new MemoryStorage();
}
function now(): string { return new Date().toISOString(); }
function createId(prefix: string): string { return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`; }
function createNumericId(state: FinzStorageState): number { return Math.max(Date.now(), state.transactions.reduce((max, item) => Math.max(max, item.id), 0) + 1); }
function emptyState(): FinzStorageState { return { version: FINZ_STORAGE_VERSION, transactions: [], categories: [], goals: [], chatLogs: [], aiActionLog: [] }; }
function isObject(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function categoryType(category: TransactionCategory): TransactionType { return category === "Gaji" || category === "Penghasilan lain" ? "income" : "expense"; }

/** Gracefully handles malformed or older browser data. */
export function deserializeFinzState(raw: string | null): FinzStorageState {
  if (!raw) return emptyState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed)) return emptyState();
    return { version: FINZ_STORAGE_VERSION, transactions: Array.isArray(parsed.transactions) ? parsed.transactions as StoredTransaction[] : [], categories: Array.isArray(parsed.categories) ? parsed.categories as CategoryRecord[] : [], goals: Array.isArray(parsed.goals) ? parsed.goals as GoalRecord[] : [], chatLogs: Array.isArray(parsed.chatLogs) ? parsed.chatLogs as ChatLogRecord[] : [], aiActionLog: Array.isArray(parsed.aiActionLog) ? parsed.aiActionLog as AiActionLogRecord[] : [] };
  } catch { return emptyState(); }
}

/** Active local adapter for desktop and mobile browsers. Its async contract is cloud-ready. */
export class LocalStorageFinzAdapter implements FinzStorageAdapter {
  private readonly storage: StorageLike;
  private readonly key: string;
  constructor(options: { storage?: StorageLike; key?: string } = {}) { this.storage = resolveStorage(options.storage); this.key = options.key ?? FINZ_STORAGE_KEY; }
  async getState(): Promise<FinzStorageState> { return deserializeFinzState(this.storage.getItem(this.key)); }
  /** Allows a cloud adapter to hydrate the active local cache without exposing its storage key. */
  async replaceState(state: FinzStorageState): Promise<void> {
    this.storage.setItem(this.key, JSON.stringify({ ...state, version: FINZ_STORAGE_VERSION }));
  }
  private async commit(mutator: (state: FinzStorageState) => void): Promise<FinzStorageState> { const state = await this.getState(); mutator(state); state.version = FINZ_STORAGE_VERSION; this.storage.setItem(this.key, JSON.stringify(state)); return state; }

  async listTransactions(userId: string, filters: TransactionFilters = {}): Promise<StoredTransaction[]> {
    const state = await this.getState(); const needle = filters.search?.trim().toLowerCase();
    const rows = state.transactions.filter((item) => item.userId === userId && (!filters.startDate || item.occurredAt >= filters.startDate) && (!filters.endDate || item.occurredAt <= filters.endDate) && (!filters.category || item.category === filters.category) && (!filters.type || item.type === filters.type) && (!filters.payment || item.payment === filters.payment) && (!needle || `${item.description} ${item.category} ${item.note ?? ""}`.toLowerCase().includes(needle)));
    const sorted = rows.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id);
    return filters.limit ? sorted.slice(0, filters.limit) : sorted;
  }

  async createTransactions(userId: string, items: CreateTransactionInput[]): Promise<StoredTransaction[]> {
    if (!items.length) return []; const created: StoredTransaction[] = [];
    await this.commit((state) => { for (const input of items) { const candidate: NewTransaction = { occurredAt: input.occurredAt, description: input.description.trim(), category: input.category, payment: input.payment, type: input.type, amount: input.amount, note: input.note ?? null }; const errors = validateTransaction(candidate); if (errors.length) throw new Error(`Transaksi tidak valid: ${errors.join(", ")}`); const timestamp = now(); const record: StoredTransaction = { ...candidate, id: createNumericId(state), userId, createdAt: timestamp, updatedAt: timestamp }; state.transactions.push(record); created.push(record); } });
    return created;
  }

  async updateTransaction(userId: string, id: number, patch: UpdateTransactionInput): Promise<StoredTransaction | null> {
    let updated: StoredTransaction | null = null;
    await this.commit((state) => { const index = state.transactions.findIndex((item) => item.userId === userId && item.id === id); if (index < 0) return; const current = state.transactions[index]; const candidate: NewTransaction = { occurredAt: patch.occurredAt ?? current.occurredAt, description: patch.description?.trim() ?? current.description, category: patch.category ?? current.category, payment: patch.payment ?? current.payment, type: patch.type ?? current.type, amount: patch.amount ?? current.amount, note: patch.note === undefined ? current.note : patch.note }; const errors = validateTransaction(candidate); if (errors.length) throw new Error(`Perubahan transaksi tidak valid: ${errors.join(", ")}`); updated = { ...current, ...candidate, updatedAt: now() }; state.transactions[index] = updated; });
    return updated;
  }

  async deleteTransaction(userId: string, id: number): Promise<boolean> { let removed = false; await this.commit((state) => { state.transactions = state.transactions.filter((item) => { const match = item.userId === userId && item.id === id; removed ||= match; return !match; }); }); return removed; }
  async listCategories(userId: string): Promise<CategoryRecord[]> { return (await this.getState()).categories.filter((item) => item.userId === userId); }

  async upsertCategory(userId: string, category: Omit<CategoryRecord, "id" | "userId" | "createdAt" | "updatedAt">): Promise<CategoryRecord> {
    if (!isValidCategory(category.name) || (category.type !== "income" && category.type !== "expense")) throw new Error("Kategori tidak valid");
    if (category.monthlyBudgetLimit !== null && (!Number.isFinite(category.monthlyBudgetLimit) || category.monthlyBudgetLimit < 0)) throw new Error("Batas anggaran tidak valid");
    let saved!: CategoryRecord; await this.commit((state) => { const index = state.categories.findIndex((item) => item.userId === userId && item.name === category.name); const timestamp = now(); if (index >= 0) { saved = { ...state.categories[index], ...category, updatedAt: timestamp }; state.categories[index] = saved; } else { saved = { ...category, id: createId("category"), userId, createdAt: timestamp, updatedAt: timestamp }; state.categories.push(saved); } }); return saved;
  }

  async ensureDefaultCategories(userId: string): Promise<CategoryRecord[]> { const existing = await this.listCategories(userId); if (existing.length) return existing; for (const name of TRANSACTION_CATEGORIES) await this.upsertCategory(userId, { name, type: categoryType(name), icon: CATEGORY_ICONS[name], monthlyBudgetLimit: null }); return this.listCategories(userId); }
  async listGoals(userId: string): Promise<GoalRecord[]> { return (await this.getState()).goals.filter((item) => item.userId === userId).sort((a, b) => a.status.localeCompare(b.status) || (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")); }
  async createGoal(userId: string, goal: Omit<GoalRecord, "id" | "userId" | "createdAt" | "updatedAt">): Promise<GoalRecord> { if (!goal.title.trim() || goal.targetAmount <= 0 || goal.currentAmount < 0 || goal.currentAmount > goal.targetAmount) throw new Error("Target tidak valid"); let created!: GoalRecord; await this.commit((state) => { const timestamp = now(); created = { ...goal, title: goal.title.trim(), id: createId("goal"), userId, createdAt: timestamp, updatedAt: timestamp }; state.goals.push(created); }); return created; }
  async updateGoal(userId: string, id: string, patch: Partial<Omit<GoalRecord, "id" | "userId" | "createdAt" | "updatedAt">>): Promise<GoalRecord | null> { let updated: GoalRecord | null = null; await this.commit((state) => { const index = state.goals.findIndex((goal) => goal.userId === userId && goal.id === id); if (index < 0) return; const candidate = { ...state.goals[index], ...patch, updatedAt: now() }; if (!candidate.title.trim() || candidate.targetAmount <= 0 || candidate.currentAmount < 0 || candidate.currentAmount > candidate.targetAmount) throw new Error("Perubahan target tidak valid"); updated = candidate; state.goals[index] = candidate; }); return updated; }
  async deleteGoal(userId: string, id: string): Promise<boolean> { let removed = false; await this.commit((state) => { state.goals = state.goals.filter((goal) => { const match = goal.userId === userId && goal.id === id; removed ||= match; return !match; }); }); return removed; }
  async deleteCategory(userId: string, id: string): Promise<boolean> { let removed = false; await this.commit((state) => { state.categories = state.categories.filter((category) => { const match = category.userId === userId && category.id === id; removed ||= match; return !match; }); }); return removed; }
  async appendChatLog(userId: string, entry: Omit<ChatLogRecord, "id" | "userId" | "timestamp"> & { timestamp?: string }): Promise<ChatLogRecord> { if (!entry.messageText.trim()) throw new Error("Pesan chat tidak boleh kosong"); let saved!: ChatLogRecord; await this.commit((state) => { saved = { ...entry, id: createId("chat"), userId, messageText: entry.messageText.trim(), timestamp: entry.timestamp ?? now() }; state.chatLogs.push(saved); }); return saved; }
  async listChatLogs(userId: string, limit = 100): Promise<ChatLogRecord[]> { return (await this.getState()).chatLogs.filter((item) => item.userId === userId).sort((a, b) => a.timestamp.localeCompare(b.timestamp)).slice(-Math.max(0, limit)); }
  async appendAiAction(userId: string, entry: Omit<AiActionLogRecord, "id" | "userId" | "createdAt" | "undoneAt" | "status"> & { status?: AiActionStatus }): Promise<AiActionLogRecord> { if (!entry.summary.trim()) throw new Error("Ringkasan aksi AI tidak boleh kosong"); let saved!: AiActionLogRecord; await this.commit((state) => { saved = { ...entry, summary: entry.summary.trim(), id: createId("ai_action"), userId, status: entry.status ?? "applied", createdAt: now(), undoneAt: null }; state.aiActionLog.unshift(saved); state.aiActionLog = state.aiActionLog.slice(0, MAX_AI_ACTIONS); }); return saved; }
  async listAiActions(userId: string, limit = 50): Promise<AiActionLogRecord[]> { return (await this.getState()).aiActionLog.filter((item) => item.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, Math.max(0, limit)); }
  async markAiActionUndone(userId: string, id: string): Promise<AiActionLogRecord | null> { let updated: AiActionLogRecord | null = null; await this.commit((state) => { const index = state.aiActionLog.findIndex((item) => item.userId === userId && item.id === id); if (index < 0) return; updated = { ...state.aiActionLog[index], status: "undone", undoneAt: now() }; state.aiActionLog[index] = updated; }); return updated; }
}

export function createFinzStorage(options: { storage?: StorageLike; key?: string } = {}): LocalStorageFinzAdapter { return new LocalStorageFinzAdapter(options); }
export function isSupportedPayment(value: string): value is PaymentMethod { return (PAYMENT_METHODS as readonly string[]).includes(value) && isValidPayment(value); }
