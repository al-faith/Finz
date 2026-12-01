import type { CategoryType, NewCategory, NewWallet } from './models.ts';

export const OPENING_BALANCE_CATEGORY_ID = 'saldo-awal';

export interface DefaultCategory {
  id: string;
  key: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { id: 'category_food', key: 'food', name: 'Makan & Minum', type: 'expense', icon: 'utensils', color: '#9a5b4f' },
  { id: 'category_transport', key: 'transport', name: 'Transportasi', type: 'expense', icon: 'car', color: '#5f6f8f' },
  { id: 'category_shopping', key: 'shopping', name: 'Belanja', type: 'expense', icon: 'bag', color: '#8a6a9a' },
  { id: 'category_entertainment', key: 'entertainment', name: 'Hiburan', type: 'expense', icon: 'music', color: '#b08a5a' },
  { id: 'category_bills', key: 'bills', name: 'Tagihan', type: 'expense', icon: 'receipt', color: '#6f7a73' },
  { id: 'category_salary', key: 'salary', name: 'Gaji', type: 'income', icon: 'wallet', color: '#2f6f78' },
  { id: 'category_other-income', key: 'other-income', name: 'Penghasilan lain', type: 'income', icon: 'trend-up', color: '#4f7f86' },
  { id: 'category_other', key: 'other', name: 'Lainnya', type: 'expense', icon: 'more', color: '#7d746a' },
  {
    id: OPENING_BALANCE_CATEGORY_ID,
    key: OPENING_BALANCE_CATEGORY_ID,
    name: 'Saldo awal',
    type: 'income',
    icon: 'flag',
    color: '#7d746a',
  },
];

export function isOpeningBalanceCategory(categoryId: string | null | undefined): boolean {
  return categoryId === OPENING_BALANCE_CATEGORY_ID;
}

export function selectableCategories<T extends { id: string }>(categories: readonly T[]): T[] {
  return categories.filter((category) => !isOpeningBalanceCategory(category.id));
}

export interface DefaultWallet extends NewWallet {
  id: string;
}

export const DEFAULT_WALLETS: readonly DefaultWallet[] = [
  {
    id: 'wallet_cash',
    name: 'Dompet tunai',
    type: 'cash',
    balance: 0,
    currency: 'IDR',
    color: '#8a6a9a',
    icon: 'wallet',
    archived: false,
    sortOrder: 0,
    goalId: null,
    deletedAt: null,
    version: 1,
  },
  {
    id: 'wallet_bank',
    name: 'Rekening bank',
    type: 'bank',
    balance: 0,
    currency: 'IDR',
    color: '#2f6f78',
    icon: 'bank',
    archived: false,
    sortOrder: 1,
    goalId: null,
    deletedAt: null,
    version: 1,
  },
  {
    id: 'wallet_ewallet',
    name: 'E-wallet',
    type: 'ewallet',
    balance: 0,
    currency: 'IDR',
    color: '#b08a5a',
    icon: 'phone',
    archived: false,
    sortOrder: 2,
    goalId: null,
    deletedAt: null,
    version: 1,
  },
];

export const DEFAULT_PAYMENT = 'QRIS';

export function defaultCategoryInputs(): NewCategory[] {
  return DEFAULT_CATEGORIES.map((category) => ({
    name: category.name,
    type: category.type,
    icon: category.icon,
    color: category.color,
    isDefault: true,
    archived: false,
    deletedAt: null,
    version: 1,
  }));
}
