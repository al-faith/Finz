import { COLLECTIONS, type SubcollectionName } from './models.ts';

export type StoreQueryOperator = '==' | '>=' | '<=';
export type StoreQueryDirection = 'ASCENDING' | 'DESCENDING';

export interface StoreQueryFilter {
  field: string;
  op: StoreQueryOperator;
}

export interface StoreQueryOrder {
  field: string;
  direction: StoreQueryDirection;
}

export interface StoreQueryDefinition {
  name: string;
  collection: SubcollectionName;
  filters: readonly StoreQueryFilter[];
  orderBy: readonly StoreQueryOrder[];
  limit: number | null;
}

export const STORE_QUERIES = {
  activeWallets: {
    name: 'activeWallets',
    collection: COLLECTIONS.wallets,
    filters: [{ field: 'deletedAt', op: '==' }],
    orderBy: [],
    limit: null,
  },
  activeCategories: {
    name: 'activeCategories',
    collection: COLLECTIONS.categories,
    filters: [{ field: 'deletedAt', op: '==' }],
    orderBy: [],
    limit: null,
  },
  activeBudgets: {
    name: 'activeBudgets',
    collection: COLLECTIONS.budgets,
    filters: [{ field: 'deletedAt', op: '==' }],
    orderBy: [],
    limit: null,
  },
  activeGoals: {
    name: 'activeGoals',
    collection: COLLECTIONS.goals,
    filters: [{ field: 'deletedAt', op: '==' }],
    orderBy: [],
    limit: null,
  },
  activeRecurringRules: {
    name: 'activeRecurringRules',
    collection: COLLECTIONS.recurringRules,
    filters: [{ field: 'deletedAt', op: '==' }],
    orderBy: [],
    limit: null,
  },
  activeDebts: {
    name: 'activeDebts',
    collection: COLLECTIONS.debts,
    filters: [{ field: 'deletedAt', op: '==' }],
    orderBy: [],
    limit: null,
  },
  goalWallets: {
    name: 'goalWallets',
    collection: COLLECTIONS.wallets,
    filters: [
      { field: 'deletedAt', op: '==' },
      { field: 'goalId', op: '==' },
    ],
    orderBy: [],
    limit: null,
  },
  activeTransactions: {
    name: 'activeTransactions',
    collection: COLLECTIONS.transactions,
    filters: [{ field: 'deletedAt', op: '==' }],
    orderBy: [],
    limit: null,
  },
  transactionsByMonth: {
    name: 'transactionsByMonth',
    collection: COLLECTIONS.transactions,
    filters: [
      { field: 'deletedAt', op: '==' },
      { field: 'date', op: '>=' },
      { field: 'date', op: '<=' },
    ],
    orderBy: [{ field: 'date', direction: 'DESCENDING' }],
    limit: 50,
  },
} as const satisfies Record<string, StoreQueryDefinition>;

export const STORE_QUERY_LIST: readonly StoreQueryDefinition[] = Object.values(STORE_QUERIES);
