import type { CategoryType, NewCategory, NewWallet } from './models.ts';

export interface DefaultCategory {
  key: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { key: 'food', name: 'Makan & Minum', type: 'expense', icon: 'utensils', color: '#9a5b4f' },
  { key: 'transport', name: 'Transportasi', type: 'expense', icon: 'car', color: '#5f6f8f' },
  { key: 'shopping', name: 'Belanja', type: 'expense', icon: 'bag', color: '#8a6a9a' },
  { key: 'entertainment', name: 'Hiburan', type: 'expense', icon: 'music', color: '#b08a5a' },
  { key: 'bills', name: 'Tagihan', type: 'expense', icon: 'receipt', color: '#6f7a73' },
  { key: 'salary', name: 'Gaji', type: 'income', icon: 'wallet', color: '#2f6f78' },
  { key: 'other-income', name: 'Penghasilan lain', type: 'income', icon: 'trend-up', color: '#4f7f86' },
  { key: 'other', name: 'Lainnya', type: 'expense', icon: 'more', color: '#7d746a' },
];

export const DEFAULT_WALLETS: readonly NewWallet[] = [
  {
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
