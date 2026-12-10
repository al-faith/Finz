import type { FinanceSnapshot, Transaction as SnapshotTransaction } from './repository.ts';
import type { SavingsGoal } from '../domain/savings.ts';
import { isOpeningBalanceCategory } from './v2/defaults.ts';
import { goalCollected } from './v2/money.ts';
import type {
  Budget as BudgetDocument,
  Category as CategoryDocument,
  Goal as GoalDocument,
  Transaction as TransactionDocument,
  Wallet as WalletDocument,
} from './v2/models.ts';

export interface CloudSnapshotProfile {
  id: string;
  displayName: string | null;
  aiConsentAt?: string | null;
}

export interface CloudSnapshotInput {
  today: string;
  profile: CloudSnapshotProfile;
  wallets: readonly WalletDocument[];
  categories: readonly CategoryDocument[];
  budgets: readonly BudgetDocument[];
  goals: readonly GoalDocument[];
  monthTransactions: readonly TransactionDocument[];
  truncated: boolean;
}

export interface CloudSnapshotResult {
  snapshot: FinanceSnapshot;
  monthTruncated: boolean;
}

function walletKind(type: WalletDocument['type']): FinanceSnapshot['wallets'][number]['kind'] {
  if (type === 'cash') return 'Tunai';
  if (type === 'ewallet') return 'E-wallet';
  return 'Bank';
}

function toCategory(category: CategoryDocument): FinanceSnapshot['categories'][number] {
  return {
    id: category.id,
    name: category.name,
    type: category.type,
  };
}

export function toSnapshotTransaction(transaction: TransactionDocument): SnapshotTransaction {
  return {
    id: transaction.id,
    title: transaction.description,
    categoryId: transaction.categoryId ?? '',
    walletId: transaction.walletId,
    toWalletId: transaction.toWalletId ?? null,
    type: transaction.type,
    amount: transaction.amount,
    date: transaction.date,
    isOpeningBalance: isOpeningBalanceCategory(transaction.categoryId),
  };
}

export function buildSnapshot(input: CloudSnapshotInput): CloudSnapshotResult {
  const categories = input.categories
    .filter((category) => category.deletedAt == null && !isOpeningBalanceCategory(category.id))
    .map(toCategory);
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const monthTransactions = input.monthTransactions
    .filter((transaction) => transaction.deletedAt == null)
    .map(toSnapshotTransaction);

  const wallets = input.wallets
    .filter((wallet) => wallet.deletedAt == null && wallet.type !== 'savings' && !wallet.archived)
    .map((wallet) => ({
      id: wallet.id,
      name: wallet.name,
      kind: walletKind(wallet.type),
      balance: wallet.balance,
    }));

  const budgets = input.budgets.map((budget) => {
    const spent = monthTransactions.reduce((total, transaction) => {
      if (transaction.type !== 'expense') return total;
      if (transaction.isOpeningBalance) return total;
      if (transaction.categoryId !== budget.categoryId) return total;
      return total + transaction.amount;
    }, 0);
    return {
      id: budget.id,
      name: categoryNames.get(budget.categoryId) ?? 'Tanpa kategori',
      spent,
      limit: budget.monthlyLimit,
    };
  });

  const savingsGoals: SavingsGoal[] = input.goals.map((goal) => {
    const pocket = input.wallets.find((wallet) =>
      wallet.type === 'savings' && wallet.deletedAt == null && wallet.goalId === goal.id,
    );
    return {
      id: goal.id,
      name: goal.title,
      target: goal.targetAmount,
      collected: goalCollected(goal, input.wallets),
      deadline: goal.deadline ?? '',
      monthlyHabit: 0,
      pocketWalletId: pocket?.id,
      status: goal.status,
      createdAt: goal.createdAt,
    };
  });

  return {
    snapshot: {
      today: input.today,
      profile: {
        id: input.profile.id,
        displayName: input.profile.displayName ?? 'Sahabat',
        ...(input.profile.aiConsentAt !== undefined ? { aiConsentAt: input.profile.aiConsentAt } : {}),
      },
      wallets,
      categories,
      transactions: monthTransactions,
      budgets,
      savingsGoals,
    },
    monthTruncated: input.truncated,
  };
}
