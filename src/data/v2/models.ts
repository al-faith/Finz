export const FINZ_SCHEMA_VERSION = 2;

export const COLLECTIONS = {
  profiles: 'profiles',
  wallets: 'wallets',
  categories: 'categories',
  transactions: 'transactions',
  budgets: 'budgets',
  goals: 'goals',
  recurringRules: 'recurring_rules',
  debts: 'debts',
  aiMemory: 'ai_memory',
  aiActionLog: 'ai_action_log',
  chatLogs: 'chat_logs',
} as const;

export type SubcollectionName = Exclude<(typeof COLLECTIONS)[keyof typeof COLLECTIONS], 'profiles'>;

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'credit' | 'investment' | 'savings';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type TransactionSource = 'manual' | 'ai' | 'recurring' | 'import';
export type GoalStatus = 'active' | 'completed' | 'paused' | 'cancelled';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type DebtDirection = 'payable' | 'receivable';
export type DebtStatus = 'open' | 'paid' | 'cancelled';
export type AiActionEntity = 'transaction' | 'wallet' | 'category' | 'budget' | 'goal' | 'recurring_rule' | 'debt';
export type AiActionOperation = 'create' | 'update' | 'delete' | 'transfer';
export type AiActionKind = 'apply' | 'undo';
export type AiMemoryKind = 'preference' | 'summary';
export type ChatSender = 'user' | 'ai';
export type AttachedWidgetType = 'none' | 'table' | 'chart' | 'transaction_card';

export const WALLET_TYPES: readonly WalletType[] = ['cash', 'bank', 'ewallet', 'credit', 'investment', 'savings'];
export const TRANSACTION_TYPES: readonly TransactionType[] = ['income', 'expense', 'transfer'];
export const TRANSACTION_SOURCES: readonly TransactionSource[] = ['manual', 'ai', 'recurring', 'import'];
export const GOAL_STATUSES: readonly GoalStatus[] = ['active', 'completed', 'paused', 'cancelled'];
export const RECURRING_FREQUENCIES: readonly RecurringFrequency[] = ['daily', 'weekly', 'monthly', 'yearly'];
export const DEBT_DIRECTIONS: readonly DebtDirection[] = ['payable', 'receivable'];
export const DEBT_STATUSES: readonly DebtStatus[] = ['open', 'paid', 'cancelled'];
export const AI_ACTION_ENTITIES: readonly AiActionEntity[] = ['transaction', 'wallet', 'category', 'budget', 'goal', 'recurring_rule', 'debt'];
export const AI_ACTION_OPERATIONS: readonly AiActionOperation[] = ['create', 'update', 'delete', 'transfer'];
export const AI_ACTION_KINDS: readonly AiActionKind[] = ['apply', 'undo'];
export const AI_MEMORY_KINDS: readonly AiMemoryKind[] = ['preference', 'summary'];
export const CHAT_SENDERS: readonly ChatSender[] = ['user', 'ai'];
export const ATTACHED_WIDGET_TYPES: readonly AttachedWidgetType[] = ['none', 'table', 'chart', 'transaction_card'];

export interface Lifecycle {
  deletedAt: string | null;
  version: number;
}

export interface TimestampLike {
  readonly seconds: number;
  readonly nanoseconds: number;
  toDate(): Date;
  toMillis(): number;
}

export interface Profile {
  displayName?: string | null;
  schemaVersion: 2;
  aiConsentAt?: string | null;
  deletionRequestedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Wallet extends Lifecycle {
  id: string;
  name: string;
  type: WalletType;
  balance: number;
  currency: 'IDR';
  color: string;
  icon: string;
  archived: boolean;
  sortOrder: number;
  goalId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Category extends Lifecycle {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isDefault: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction extends Lifecycle {
  id: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId?: string | null;
  categoryId?: string | null;
  note?: string | null;
  date: string;
  source: TransactionSource;
  description: string;
  payment?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Budget extends Lifecycle {
  id: string;
  categoryId: string;
  monthlyLimit: number;
  createdAt: string;
  updatedAt: string;
}

export interface Goal extends Lifecycle {
  id: string;
  title: string;
  targetAmount: number;
  deadline?: string | null;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringRule extends Lifecycle {
  id: string;
  description: string;
  type: Exclude<TransactionType, 'transfer'>;
  amount: number;
  walletId: string;
  categoryId: string;
  payment?: string | null;
  frequency: RecurringFrequency;
  interval: number;
  nextRunAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Debt extends Lifecycle {
  id: string;
  direction: DebtDirection;
  counterparty: string;
  principal: number;
  remaining: number;
  walletId?: string | null;
  dueDate?: string | null;
  status: DebtStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AiMemory {
  id: string;
  kind: AiMemoryKind;
  key: string;
  value: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiActionLog {
  id: string;
  entity: AiActionEntity;
  operation: AiActionOperation;
  summary: string;
  before: Array<Record<string, unknown>>;
  after: Array<Record<string, unknown>>;
  kind: AiActionKind;
  originActionId?: string | null;
  createdAt: string;
  expiresAt: TimestampLike;
}

export interface ChatLog {
  id: string;
  sender: ChatSender;
  messageText: string;
  attachedWidgetType: AttachedWidgetType;
  widgetPayload?: Record<string, unknown> | null;
  createdAt: string;
}

export const PROFILE_FIELDS = [
  'displayName', 'schemaVersion', 'aiConsentAt', 'deletionRequestedAt',
  'createdAt', 'updatedAt',
] as const satisfies readonly (keyof Profile)[];

export const WALLET_FIELDS = [
  'name', 'type', 'balance', 'currency', 'color', 'icon', 'archived', 'sortOrder',
  'goalId', 'deletedAt', 'version', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof Wallet)[];

export const CATEGORY_FIELDS = [
  'name', 'type', 'icon', 'color', 'isDefault', 'archived',
  'deletedAt', 'version', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof Category)[];

export const TRANSACTION_FIELDS = [
  'type', 'amount', 'walletId', 'toWalletId', 'categoryId', 'note',
  'date', 'source', 'description', 'payment',
  'deletedAt', 'version', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof Transaction)[];

export const BUDGET_FIELDS = [
  'categoryId', 'monthlyLimit', 'deletedAt', 'version', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof Budget)[];

export const GOAL_FIELDS = [
  'title', 'targetAmount', 'deadline', 'status', 'deletedAt', 'version', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof Goal)[];

export const RECURRING_RULE_FIELDS = [
  'description', 'type', 'amount', 'walletId', 'categoryId', 'payment',
  'frequency', 'interval', 'nextRunAt', 'active',
  'deletedAt', 'version', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof RecurringRule)[];

export const DEBT_FIELDS = [
  'direction', 'counterparty', 'principal', 'remaining', 'walletId',
  'dueDate', 'status', 'deletedAt', 'version', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof Debt)[];

export const AI_MEMORY_FIELDS = ['kind', 'key', 'value', 'createdAt', 'updatedAt'] as const satisfies readonly (keyof AiMemory)[];

export const AI_ACTION_LOG_FIELDS = [
  'entity', 'operation', 'summary', 'before', 'after', 'kind',
  'originActionId', 'createdAt', 'expiresAt',
] as const satisfies readonly (keyof AiActionLog)[];

export const CHAT_LOG_FIELDS = [
  'sender', 'messageText', 'attachedWidgetType', 'widgetPayload', 'createdAt',
] as const satisfies readonly (keyof ChatLog)[];

export type NewWallet = Omit<Wallet, 'id' | 'createdAt' | 'updatedAt'>;
export type NewCategory = Omit<Category, 'id' | 'createdAt' | 'updatedAt'>;
export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;
export type NewBudget = Omit<Budget, 'id' | 'createdAt' | 'updatedAt'>;
export type NewGoal = Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>;
export type NewRecurringRule = Omit<RecurringRule, 'id' | 'createdAt' | 'updatedAt'>;
export type NewDebt = Omit<Debt, 'id' | 'createdAt' | 'updatedAt'>;
export type NewAiMemory = Omit<AiMemory, 'id' | 'createdAt' | 'updatedAt'>;
export type NewAiActionLog = Omit<AiActionLog, 'id' | 'createdAt' | 'expiresAt'> & {
  createdAt?: string;
  expiresAt?: TimestampLike;
};
export type NewChatLog = Omit<ChatLog, 'id' | 'createdAt'> & { createdAt?: string };

export interface TransactionFilters {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  walletId?: string;
  type?: TransactionType;
  search?: string;
  limit?: number;
}

export interface BootstrapReady {
  kind: 'ready';
  profile: Profile;
  created: boolean;
}

export interface BootstrapWipePending {
  kind: 'wipe-pending';
}

export type BootstrapResult = BootstrapReady | BootstrapWipePending;

export function userPath(uid: string): string {
  return `users/${uid}`;
}

export function userCollectionPath(uid: string, collectionName: SubcollectionName): string {
  return `${userPath(uid)}/${collectionName}`;
}

export function userDocumentPath(uid: string, collectionName: SubcollectionName, id: string): string {
  return `${userCollectionPath(uid, collectionName)}/${id}`;
}

export const profilePath = userPath;
export const walletPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.wallets, id);
export const categoryPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.categories, id);
export const transactionPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.transactions, id);
export const budgetPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.budgets, id);
export const goalPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.goals, id);
export const recurringRulePath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.recurringRules, id);
export const debtPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.debts, id);
export const aiMemoryPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.aiMemory, id);
export const aiActionLogPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.aiActionLog, id);
export const chatLogPath = (uid: string, id: string): string => userDocumentPath(uid, COLLECTIONS.chatLogs, id);
