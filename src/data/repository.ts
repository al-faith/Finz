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

export interface FinanceRepository {
  loadSnapshot(): Promise<FinanceSnapshot>;
}
