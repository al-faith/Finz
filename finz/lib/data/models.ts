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

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'credit' | 'investment';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type TransactionSource = 'manual' | 'ai' | 'recurring' | 'import';
export type PaymentMethod = 'QRIS' | 'Cash' | 'Transfer' | 'Debit' | 'OVO' | 'Lainnya';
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

export const WALLET_TYPES: readonly WalletType[] = ['cash', 'bank', 'ewallet', 'credit', 'investment'];
export const TRANSACTION_TYPES: readonly TransactionType[] = ['income', 'expense', 'transfer'];
export const TRANSACTION_SOURCES: readonly TransactionSource[] = ['manual', 'ai', 'recurring', 'import'];
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['QRIS', 'Cash', 'Transfer', 'Debit', 'OVO', 'Lainnya'];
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

export interface Profile {
  userId: string;
  displayName: string | null;
  schemaVersion: 2;
  aiConsentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Wallet {
  id: string;
  userId: string;
  name: string;
  type: WalletType;
  openingBalance: number;
  currency: 'IDR';
  color: string;
  icon: string;
  archived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isDefault: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  note: string | null;
  date: string;
  source: TransactionSource;
  description: string;
  payment: PaymentMethod;
  legacyId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: string;
  userId: string;
  categoryId: string;
  monthlyLimit: number;
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringRule {
  id: string;
  userId: string;
  description: string;
  type: 'income' | 'expense';
  amount: number;
  walletId: string;
  categoryId: string;
  payment: PaymentMethod;
  frequency: RecurringFrequency;
  interval: number;
  nextRunAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Debt {
  id: string;
  userId: string;
  direction: DebtDirection;
  counterparty: string;
  principal: number;
  remaining: number;
  walletId: string | null;
  dueDate: string | null;
  status: DebtStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AiMemory {
  id: string;
  userId: string;
  kind: AiMemoryKind;
  key: string;
  value: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiActionLog {
  id: string;
  userId: string;
  entity: AiActionEntity;
  operation: AiActionOperation;
  summary: string;
  before: Array<Record<string, unknown>>;
  after: Array<Record<string, unknown>>;
  kind: AiActionKind;
  originActionId: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface ChatLog {
  id: string;
  userId: string;
  sender: ChatSender;
  messageText: string;
  attachedWidgetType: AttachedWidgetType;
  widgetPayload: Record<string, unknown> | null;
  createdAt: string;
}

export type NewWallet = Omit<Wallet, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewCategory = Omit<Category, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewTransaction = Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewBudget = Omit<Budget, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewGoal = Omit<Goal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewRecurringRule = Omit<RecurringRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewDebt = Omit<Debt, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewAiMemory = Omit<AiMemory, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type NewAiActionLog = Omit<AiActionLog, 'id' | 'userId' | 'createdAt' | 'expiresAt'> & {
  createdAt?: string;
  expiresAt?: string;
};
export type NewChatLog = Omit<ChatLog, 'id' | 'userId' | 'createdAt'> & { createdAt?: string };

export interface TransactionFilters {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  walletId?: string;
  type?: TransactionType;
  search?: string;
  limit?: number;
}

export interface BootstrapResult {
  profile: Profile;
  wallets: Wallet[];
  categories: Category[];
}
