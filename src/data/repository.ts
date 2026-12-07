import type { SavingsGoal } from '../domain/savings';

export type TransactionKind = 'income' | 'expense' | 'transfer';
export type CategoryKind = 'income' | 'expense';

export interface Profile {
  id: string;
  displayName: string;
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

export interface FinanceActions {
  createWallet(input: CreateWalletInput): Promise<void>;
  createTransaction(input: CreateTransactionInput): Promise<string>;
  softDeleteTransaction(id: string): Promise<void>;
  restoreTransaction(id: string): Promise<void>;
  setDisplayName(name: string): Promise<void>;
  createGoal(input: CreateGoalInput): Promise<void>;
  depositToGoal(input: DepositToGoalInput): Promise<string>;
  withdrawFromGoal(input: WithdrawFromGoalInput): Promise<string>;
  closeGoal(goalId: string, status: GoalCloseStatus): Promise<void>;
  deleteGoal(goalId: string): Promise<void>;
  recomputeBalances(): Promise<RecomputeResult>;
  exportData(): Promise<ExportData>;
  wipeAllData(options?: WipeOptions): Promise<WipeResult>;
}

export interface MonthTransactions {
  items: Transaction[];
  truncated: boolean;
}

export interface FinanceRepository {
  readonly mode: FinanceRepositoryMode;
  readonly actions?: FinanceActions;
  loadSnapshot(): Promise<FinanceSnapshot>;
  loadMonth?(monthKey: string): Promise<MonthTransactions>;
  loadRange?(from: string, to: string): Promise<MonthTransactions>;
  watch?(listener: (state: FinanceState) => void): () => void;
}
