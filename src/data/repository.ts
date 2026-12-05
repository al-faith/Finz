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

export interface FinanceActions {
  createWallet(input: CreateWalletInput): Promise<void>;
  createTransaction(input: CreateTransactionInput): Promise<string>;
  softDeleteTransaction(id: string): Promise<void>;
  restoreTransaction(id: string): Promise<void>;
  setDisplayName(name: string): Promise<void>;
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
