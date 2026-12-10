import type { SavingsGoal } from '../domain/savings';

export type TransactionKind = 'income' | 'expense' | 'transfer';
export type CategoryKind = 'income' | 'expense';

export interface Profile {
  id: string;
  displayName: string;
  aiConsentAt?: string | null;
}

export interface Wallet {
  id: string;
  name: string;
  kind: 'Tunai' | 'Bank' | 'E-wallet';
  balance: number;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryKind;
}

export interface Transaction {
  id: string;
  title: string;
  categoryId: string;
  walletId: string;
  toWalletId?: string | null;
  type: TransactionKind;
  amount: number;
  date: string;
  isOpeningBalance?: boolean;
}

export interface Budget {
  id: string;
  categoryId?: string;
  name: string;
  spent: number;
  limit: number;
}

export interface FinanceSnapshot {
  today: string;
  profile: Profile;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
}

export type FinanceState =
  | { status: 'loading' }
  | { status: 'ready'; data: FinanceSnapshot; monthTruncated: boolean; pendingWrites: boolean }
  | { status: 'error'; message: string }
  | { status: 'wipe-pending' };

export type FinanceRepositoryMode = 'demo' | 'cloud';

export interface CreateWalletInput {
  name: string;
  type: Wallet['kind'];
  openingBalance: number;
}

export interface CreateTransactionInput {
  type: TransactionKind;
  amount: number;
  walletId: string;
  toWalletId?: string;
  categoryId?: string;
  description: string;
  date: string;
  source?: 'manual' | 'ai';
}

export interface CreateGoalInput {
  name: string;
  targetAmount: number;
  deadline: string | null;
}

export interface DepositToGoalInput {
  goalId: string;
  amount: number;
  fromWalletId: string;
  date: string;
}

export interface WithdrawFromGoalInput {
  goalId: string;
  amount: number;
  toWalletId: string;
  date: string;
}

export type GoalCloseStatus = 'completed' | 'cancelled';

export interface RecomputeResult {
  adjusted: number;
}

export interface ExportData {
  wallets: unknown[];
  categories: unknown[];
  transactions: unknown[];
  budgets: unknown[];
  goals: unknown[];
}

export interface WipeProgress {
  stage: string;
  percent: number;
}

export type WipeResult =
  | { kind: 'done' }
  | { kind: 'akun-login-tersisa'; message: string };

export interface WipeOptions {
  onProgress?: (progress: WipeProgress) => void;
}

export interface AiActionLogInput {
  entity: 'transaction' | 'wallet' | 'category' | 'budget' | 'goal' | 'recurring_rule' | 'debt';
  operation: 'create' | 'update' | 'delete' | 'transfer';
  summary: string;
  before: Array<Record<string, unknown>>;
  after: Array<Record<string, unknown>>;
  kind: 'apply' | 'undo';
  originActionId?: string | null;
}

export interface ChatMessageRecord {
  id: string;
  sender: 'user' | 'ai';
  messageText: string;
  attachedWidgetType: 'none' | 'table' | 'chart' | 'transaction_card';
  widgetPayload?: Record<string, unknown> | null;
  createdAt: string;
}

export interface CreateCategoryInput {
  name: string;
  type: CategoryKind;
}

export interface UpsertBudgetInput {
  categoryId: string;
  monthlyLimit: number;
}

export interface AccountInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  isAnonymous: boolean;
}

export type GoogleLinkResult =
  | { kind: 'linked'; account: AccountInfo }
  | { kind: 'already-in-use'; message: string };

export interface FinanceActions {
  createWallet(input: CreateWalletInput): Promise<void>;
  updateWallet?(id: string, name: string): Promise<void>;
  deleteWallet?(id: string): Promise<void>;
  createCategory?(input: CreateCategoryInput): Promise<void>;
  deleteCategory?(id: string): Promise<void>;
  upsertBudget?(input: UpsertBudgetInput): Promise<void>;
  deleteBudget?(id: string): Promise<void>;
  createTransaction(input: CreateTransactionInput): Promise<string>;
  softDeleteTransaction(id: string): Promise<void>;
  restoreTransaction(id: string): Promise<void>;
  setDisplayName(name: string): Promise<void>;
  grantAiConsent?(): Promise<void>;
  recordAiAction?(input: AiActionLogInput): Promise<string>;
  listChatLogs?(): Promise<ChatMessageRecord[]>;
  appendChatLog?(input: Omit<ChatMessageRecord, 'id' | 'createdAt'>): Promise<ChatMessageRecord>;
  clearChatLogs?(): Promise<void>;
  createGoal(input: CreateGoalInput): Promise<void>;
  depositToGoal(input: DepositToGoalInput): Promise<string>;
  withdrawFromGoal(input: WithdrawFromGoalInput): Promise<string>;
  closeGoal(goalId: string, status: GoalCloseStatus): Promise<void>;
  deleteGoal(goalId: string): Promise<void>;
  recomputeBalances(): Promise<RecomputeResult>;
  exportData(): Promise<ExportData>;
  wipeAllData(options?: WipeOptions): Promise<WipeResult>;
  linkGoogleAccount?(): Promise<GoogleLinkResult>;
  signInWithGoogle?(usePendingCredential?: boolean): Promise<void>;
  signOutAccount?(): Promise<void>;
}

export interface MonthTransactions {
  items: Transaction[];
  truncated: boolean;
}

export interface FinanceRepository {
  readonly mode: FinanceRepositoryMode;
  readonly account?: AccountInfo;
  readonly actions?: FinanceActions;
  loadSnapshot(): Promise<FinanceSnapshot>;
  loadMonth?(monthKey: string): Promise<MonthTransactions>;
  loadRange?(from: string, to: string): Promise<MonthTransactions>;
  watch?(listener: (state: FinanceState) => void): () => void;
}
