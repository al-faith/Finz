import { lastMonths, monthKey } from '../design/dates.ts';
import type { SavingsGoal } from '../domain/savings';
import type { FinanceSnapshot, MonthTransactions, Transaction } from './repository';

export const DEMO_TODAY = '2026-11-29';

export const DEMO_SAVINGS_GOALS: SavingsGoal[] = [
  {
    id: 'laptop',
    name: 'Laptop',
    target: 15_000_000,
    collected: 6_200_000,
    deadline: '2027-08-31',
    monthlyHabit: 800_000,
  },
  {
    id: 'emergency',
    name: 'Dana darurat',
    target: 30_000_000,
    collected: 12_500_000,
    deadline: '2028-03-31',
    monthlyHabit: 1_200_000,
  },
  {
    id: 'holiday',
    name: 'Liburan',
    target: 8_000_000,
    collected: 3_400_000,
    deadline: '2027-06-30',
    monthlyHabit: 400_000,
  },
];

export const DEMO_SNAPSHOT: FinanceSnapshot = {
  today: DEMO_TODAY,
  profile: {
    id: 'demo-user',
    displayName: 'Sahabat',
  },
  wallets: [
    { id: 'cash', name: 'Tunai', kind: 'Tunai', balance: 820_000 },
    { id: 'bank', name: 'Rekening utama', kind: 'Bank', balance: 3_200_000 },
    { id: 'ewallet', name: 'Dompet digital', kind: 'E-wallet', balance: 800_000 },
  ],
  categories: [
    { id: 'salary', name: 'Gaji', type: 'income' },
    { id: 'food', name: 'Makan', type: 'expense' },
    { id: 'bills', name: 'Tagihan', type: 'expense' },
    { id: 'transport', name: 'Transport', type: 'expense' },
    { id: 'shopping', name: 'Belanja', type: 'expense' },
    { id: 'other', name: 'Lainnya', type: 'expense' },
  ],
  transactions: [
    {
      id: 'tx-1',
      title: 'Makan siang',
      categoryId: 'food',
      walletId: 'cash',
      type: 'expense',
      amount: 38_000,
      date: '2026-11-29',
    },
    {
      id: 'tx-2',
      title: 'Listrik bulan ini',
      categoryId: 'bills',
      walletId: 'bank',
      type: 'expense',
      amount: 245_000,
      date: '2026-11-28',
    },
    {
      id: 'tx-3',
      title: 'Transport ke kantor',
      categoryId: 'transport',
      walletId: 'ewallet',
      type: 'expense',
      amount: 18_000,
      date: '2026-11-27',
    },
    {
      id: 'tx-4',
      title: 'Belanja bulanan',
      categoryId: 'shopping',
      walletId: 'bank',
      type: 'expense',
      amount: 1_379_000,
      date: '2026-11-26',
    },
    {
      id: 'tx-5',
      title: 'Gaji bulan ini',
      categoryId: 'salary',
      walletId: 'bank',
      type: 'income',
      amount: 6_500_000,
      date: '2026-11-25',
    },
  ],
  budgets: [
    { id: 'daily', name: 'Belanja harian', spent: 680_000, limit: 1_000_000 },
    { id: 'transport', name: 'Transport', spent: 210_000, limit: 400_000 },
  ],
  savingsGoals: DEMO_SAVINGS_GOALS,
};

const DEMO_MONTH_KEYS = lastMonths(monthKey(DEMO_TODAY), 6);
const CURRENT_DEMO_MONTH = monthKey(DEMO_TODAY);

function demoMonth(month: string, index: number): Transaction[] {
  const day = (value: number) => `${month}-${String(value).padStart(2, '0')}`;
  return [
    {
      id: `demo-${month}-income`,
      title: 'Pemasukan demo',
      categoryId: 'salary',
      walletId: 'bank',
      type: 'income',
      amount: 6_500_000 + index * 150_000,
      date: day(25),
    },
    {
      id: `demo-${month}-food`,
      title: 'Makan demo',
      categoryId: 'food',
      walletId: 'cash',
      type: 'expense',
      amount: 1_150_000 + index * 65_000,
      date: day(7),
    },
    {
      id: `demo-${month}-bills`,
      title: 'Tagihan demo',
      categoryId: 'bills',
      walletId: 'bank',
      type: 'expense',
      amount: 420_000 + index * 20_000,
      date: day(12),
    },
    {
      id: `demo-${month}-transport`,
      title: 'Transport demo',
      categoryId: 'transport',
      walletId: 'ewallet',
      type: 'expense',
      amount: 310_000 + index * 15_000,
      date: day(15),
    },
    {
      id: `demo-${month}-shopping`,
      title: 'Belanja demo',
      categoryId: 'shopping',
      walletId: 'bank',
      type: 'expense',
      amount: 720_000 + (index % 3) * 80_000,
      date: day(18),
    },
    {
      id: `demo-${month}-transfer`,
      title: 'Transfer demo',
      categoryId: '',
      walletId: 'bank',
      type: 'transfer',
      amount: 500_000,
      date: day(20),
    },
  ];
}

export const DEMO_MONTHS: Record<string, MonthTransactions> = {};
for (const [index, key] of DEMO_MONTH_KEYS.entries()) {
  DEMO_MONTHS[key] = {
    items: key === CURRENT_DEMO_MONTH ? DEMO_SNAPSHOT.transactions : demoMonth(key, index),
    truncated: false,
  };
}
