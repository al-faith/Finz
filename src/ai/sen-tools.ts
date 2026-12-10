import { periodSummary } from '../data/v2/money.ts';
import type {
  CreateGoalInput,
  CreateTransactionInput,
  CreateWalletInput,
  DepositToGoalInput,
  FinanceSnapshot,
  Transaction,
  Wallet,
  WithdrawFromGoalInput,
} from '../data/repository.ts';
import { summarizeSavings } from '../domain/savings.ts';

export const AI_UNDO_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export interface WorkerToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface SenFinancialContext {
  today: string;
  displayName: string;
  summary: {
    availableBalance: number;
    savedBalance: number;
    monthIncome: number;
    monthExpense: number;
    monthCashFlow: number;
    savingsRate: number;
    averageDailyExpense: number;
  };
  wallets: Array<{ id: string; name: string; kind: string; balance: number }>;
  categories: Array<{ id: string; name: string; type: 'income' | 'expense' }>;
  goals: Array<{
    id: string;
    name: string;
    target: number;
    collected: number;
    remaining: number;
    progress: number;
    deadline: string | null;
    suggestedMonthly: number;
    status: string;
  }>;
  recentTransactions: Array<{
    id: string;
    date: string;
    type: 'income' | 'expense' | 'transfer';
    amount: number;
    title: string;
    categoryId: string | null;
    walletId: string;
    toWalletId: string | null;
  }>;
}

export type PlannedOperation =
  | {
    kind: 'add_transaction';
    input: CreateTransactionInput;
    walletName: string;
    toWalletName?: string;
    categoryName?: string;
  }
  | {
    kind: 'delete_transaction';
    transaction: Transaction;
    walletName: string;
    categoryName?: string;
  }
  | {
    kind: 'deposit_goal';
    input: DepositToGoalInput;
    goalName: string;
    walletName: string;
  }
  | {
    kind: 'withdraw_goal';
    input: WithdrawFromGoalInput;
    goalName: string;
    walletName: string;
  }
  | {
    kind: 'create_goal';
    input: CreateGoalInput;
  }
  | {
    kind: 'create_wallet';
    input: CreateWalletInput;
  };

export interface PlannedActionBatch {
  mode: 'auto' | 'confirm';
  reason: string;
  operations: PlannedOperation[];
  warnings: string[];
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function resolveAiTransactionDate(value: unknown, today: string): { date: string; adjusted: boolean } {
  if (!isIsoDate(value)) return { date: today, adjusted: false };
  // Prevent future dates (e.g. UTC drift) from hiding transactions outside current period.
  if (value > today) return { date: today, adjusted: true };
  // Guard against LLM stale-year hallucinations (e.g. 2024/2025 when today is 2026).
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const valueMs = Date.parse(`${value}T00:00:00Z`);
  const ageDays = Math.floor((todayMs - valueMs) / 86_400_000);
  if (ageDays > 365) {
    return { date: today, adjusted: true };
  }
  return { date: value, adjusted: false };
}

function nonNegativeInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return null;
  return value;
}

function parseWalletKind(value: unknown): Wallet['kind'] {
  if (value === 'Tunai' || value === 'Bank' || value === 'E-wallet') return value;
  const lower = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (lower === 'bank') return 'Bank';
  if (lower === 'ewallet' || lower === 'e-wallet' || lower === 'dompet digital') return 'E-wallet';
  return 'Tunai';
}

function positiveInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) return null;
  return value;
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function findWallet(snapshot: FinanceSnapshot, ref: unknown) {
  const key = cleanText(ref, 120);
  if (!key) return null;
  const exactId = snapshot.wallets.find((wallet) => wallet.id === key);
  if (exactId) return exactId;
  const lower = key.toLowerCase();
  const byName = snapshot.wallets.filter((wallet) => wallet.name.toLowerCase() === lower);
  return byName.length === 1 ? byName[0] : null;
}

function findCategory(snapshot: FinanceSnapshot, ref: unknown, type: 'income' | 'expense') {
  const key = cleanText(ref, 120);
  if (!key) return null;
  const exactId = snapshot.categories.find((category) => category.id === key && category.type === type);
  if (exactId) return exactId;
  const lower = key.toLowerCase();
  const byName = snapshot.categories.filter(
    (category) => category.type === type && category.name.toLowerCase() === lower,
  );
  return byName.length === 1 ? byName[0] : null;
}

function findGoal(snapshot: FinanceSnapshot, ref: unknown) {
  const key = cleanText(ref, 120);
  if (!key) return null;
  const activeGoals = snapshot.savingsGoals.filter((goal) => (goal.status ?? 'active') === 'active');
  const exactId = activeGoals.find((goal) => goal.id === key);
  if (exactId) return exactId;
  const lower = key.toLowerCase();
  const byName = activeGoals.filter((goal) => goal.name.toLowerCase() === lower);
  return byName.length === 1 ? byName[0] : null;
}

export function buildFinancialContext(snapshot: FinanceSnapshot): SenFinancialContext {
  const month = periodSummary(snapshot.transactions, false, snapshot.today);
  const activeGoals = snapshot.savingsGoals.filter((goal) => (goal.status ?? 'active') === 'active');
  const savings = summarizeSavings(activeGoals, snapshot.today);
  const availableBalance = snapshot.wallets.reduce((sum, wallet) => sum + wallet.balance, 0);

  return {
    today: snapshot.today,
    displayName: snapshot.profile.displayName || 'Sahabat',
    summary: {
      availableBalance,
      savedBalance: savings.totalCollected,
      monthIncome: month.income,
      monthExpense: month.expense,
      monthCashFlow: month.cashFlow,
      savingsRate: Math.round(month.savingsRate * 1000) / 10,
      averageDailyExpense: month.averageDailyExpense,
    },
    wallets: snapshot.wallets.map((wallet) => ({
      id: wallet.id,
      name: wallet.name,
      kind: wallet.kind,
      balance: wallet.balance,
    })),
    categories: snapshot.categories.map((category) => ({
      id: category.id,
      name: category.name,
      type: category.type,
    })),
    goals: savings.rows.map(({ goal, metrics }) => ({
      id: goal.id,
      name: goal.name,
      target: goal.target,
      collected: goal.collected,
      remaining: metrics.remaining,
      progress: metrics.progress,
      deadline: goal.deadline || null,
      suggestedMonthly: metrics.suggestedMonthly,
      status: metrics.status,
    })),
    recentTransactions: snapshot.transactions
      .filter((item) => !item.isOpeningBalance)
      .slice(0, 15)
      .map((item) => ({
        id: item.id,
        date: item.date,
        type: item.type,
        amount: item.amount,
        title: item.title,
        categoryId: item.categoryId || null,
        walletId: item.walletId,
        toWalletId: item.toWalletId ?? null,
      })),
  };
}

export function planToolCalls(
  toolCalls: readonly WorkerToolCall[],
  snapshot: FinanceSnapshot,
  options?: { forceConfirm?: boolean; forceConfirmReason?: string },
): PlannedActionBatch {
  const operations: PlannedOperation[] = [];
  const warnings: string[] = [];
  let mustConfirm = Boolean(options?.forceConfirm) || toolCalls.length > 1;
  let confirmReason = options?.forceConfirm
    ? options.forceConfirmReason ?? 'Periksa hasil pembacaan struk sebelum disimpan.'
    : toolCalls.length > 1
      ? 'Lebih dari satu aksi perlu persetujuanmu.'
      : '';

  for (const call of toolCalls) {
    const args = call.arguments ?? {};

    if (call.name === 'add_transactions') {
      const items = Array.isArray(args.items) ? args.items : [];
      if (items.length === 0) {
        warnings.push('Detail transaksi dari Sen belum lengkap.');
        continue;
      }
      if (items.length > 1) {
        mustConfirm = true;
        confirmReason = `Ada ${items.length} transaksi sekaligus yang perlu kamu periksa dulu.`;
      }

      for (const raw of items) {
        if (!raw || typeof raw !== 'object') {
          warnings.push('Ada satu item transaksi yang tidak valid.');
          continue;
        }
        const entry = raw as Record<string, unknown>;
        const type = entry.type;
        if (type !== 'expense' && type !== 'income' && type !== 'transfer') {
          warnings.push('Jenis transaksi tidak dikenali.');
          continue;
        }
        const amount = positiveInt(entry.amount);
        if (!amount) {
          warnings.push('Nominal transaksi harus bilangan bulat lebih dari nol.');
          continue;
        }
        const wallet = findWallet(snapshot, entry.walletId) ?? (snapshot.wallets.length === 1 ? snapshot.wallets[0] : null);
        if (!wallet) {
          warnings.push('Dompet belum ditemukan. Pastikan kamu sudah punya dompet.');
          continue;
        }
        const resolvedDate = resolveAiTransactionDate(entry.date, snapshot.today);
        const date = resolvedDate.date;
        if (date.slice(0, 7) !== snapshot.today.slice(0, 7)) {
          mustConfirm = true;
          confirmReason = 'Tanggal transaksi berada di bulan lain; periksa dulu sebelum disimpan.';
        }
        const description = cleanText(entry.description, 120) || (type === 'transfer' ? 'Transfer' : 'Transaksi');

        if (type === 'transfer') {
          const toWallet = findWallet(snapshot, entry.toWalletId);
          if (!toWallet || toWallet.id === wallet.id) {
            warnings.push('Dompet tujuan transfer tidak valid atau sama dengan dompet asal.');
            continue;
          }
          operations.push({
            kind: 'add_transaction',
            input: {
              type: 'transfer',
              amount,
              walletId: wallet.id,
              toWalletId: toWallet.id,
              description,
              date,
              source: 'ai',
            },
            walletName: wallet.name,
            toWalletName: toWallet.name,
          });
          continue;
        }

        const category = findCategory(snapshot, entry.categoryId, type)
          ?? snapshot.categories.find((item) => item.type === type);
        if (!category) {
          warnings.push(`Kategori ${type === 'income' ? 'pemasukan' : 'pengeluaran'} belum tersedia.`);
          continue;
        }
        if (!findCategory(snapshot, entry.categoryId, type)) {
          mustConfirm = true;
          confirmReason = 'Kategori perlu kamu pastikan dulu sebelum disimpan.';
        }

        operations.push({
          kind: 'add_transaction',
          input: {
            type,
            amount,
            walletId: wallet.id,
            categoryId: category.id,
            description,
            date,
            source: 'ai',
          },
          walletName: wallet.name,
          categoryName: category.name,
        });
      }
      continue;
    }

    if (call.name === 'delete_transactions') {
      mustConfirm = true;
      confirmReason = cleanText(args.reason, 160) || 'Penghapusan transaksi memerlukan konfirmasimu.';
      const ids = Array.isArray(args.transactionIds) ? args.transactionIds : [];
      const seen = new Set<string>();
      for (const rawId of ids) {
        const id = cleanText(rawId, 120);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const target = snapshot.transactions.find((item) => item.id === id && !item.isOpeningBalance);
        if (!target) {
          warnings.push('Salah satu transaksi yang diminta tidak ditemukan di bulan ini.');
          continue;
        }
        const walletName = snapshot.wallets.find((w) => w.id === target.walletId)?.name ?? 'Dompet';
        const categoryName = snapshot.categories.find((c) => c.id === target.categoryId)?.name;
        operations.push({
          kind: 'delete_transaction',
          transaction: target,
          walletName,
          categoryName,
        });
      }
      continue;
    }

    if (call.name === 'deposit_to_goal') {
      const goal = findGoal(snapshot, args.goalId);
      const wallet = findWallet(snapshot, args.fromWalletId) ?? (snapshot.wallets.length === 1 ? snapshot.wallets[0] : null);
      const amount = positiveInt(args.amount);
      const date = resolveAiTransactionDate(args.date, snapshot.today).date;
      if (!goal || !wallet || !amount) {
        warnings.push('Detail setoran tabungan belum lengkap.');
        continue;
      }
      operations.push({
        kind: 'deposit_goal',
        input: { goalId: goal.id, fromWalletId: wallet.id, amount, date },
        goalName: goal.name,
        walletName: wallet.name,
      });
      continue;
    }

    if (call.name === 'withdraw_from_goal') {
      mustConfirm = true;
      confirmReason = 'Penarikan dari tabungan memerlukan konfirmasimu.';
      const goal = findGoal(snapshot, args.goalId);
      const wallet = findWallet(snapshot, args.toWalletId) ?? (snapshot.wallets.length === 1 ? snapshot.wallets[0] : null);
      const amount = positiveInt(args.amount);
      const date = resolveAiTransactionDate(args.date, snapshot.today).date;
      if (!goal || !wallet || !amount) {
        warnings.push('Detail penarikan tabungan belum lengkap.');
        continue;
      }
      if (amount > goal.collected) {
        warnings.push(`Nominal tarik melebihi saldo kantong ${goal.name}.`);
        continue;
      }
      operations.push({
        kind: 'withdraw_goal',
        input: { goalId: goal.id, toWalletId: wallet.id, amount, date },
        goalName: goal.name,
        walletName: wallet.name,
      });
      continue;
    }

    if (call.name === 'create_goal') {
      const name = cleanText(args.name, 80);
      const targetAmount = positiveInt(args.targetAmount);
      const deadline = args.deadline == null || args.deadline === ''
        ? null
        : isIsoDate(args.deadline) && args.deadline >= snapshot.today
          ? args.deadline
          : null;
      if (!name || !targetAmount) {
        warnings.push('Nama atau nominal target tabungan belum valid.');
        continue;
      }
      if (args.deadline && !deadline) {
        mustConfirm = true;
        confirmReason = 'Tenggat target perlu diperiksa ulang.';
      }
      operations.push({
        kind: 'create_goal',
        input: { name, targetAmount, deadline },
      });
      continue;
    }

    if (call.name === 'create_wallet') {
      const name = cleanText(args.name, 80);
      const openingBalance = args.openingBalance == null ? 0 : nonNegativeInt(args.openingBalance);
      if (!name || openingBalance === null) {
        warnings.push('Nama atau saldo awal dompet baru belum valid.');
        continue;
      }
      const duplicate = snapshot.wallets.some((w) => w.name.toLowerCase() === name.toLowerCase());
      if (duplicate) {
        warnings.push(`Dompet "${name}" sudah ada.`);
        continue;
      }
      operations.push({
        kind: 'create_wallet',
        input: {
          name,
          type: parseWalletKind(args.type),
          openingBalance,
        },
      });
      continue;
    }
  }

  if (operations.length > 1) {
    mustConfirm = true;
    if (!confirmReason) confirmReason = `Ada ${operations.length} aksi yang perlu kamu konfirmasi dulu.`;
  }

  return {
    mode: mustConfirm ? 'confirm' : 'auto',
    reason: confirmReason,
    operations,
    warnings,
  };
}

export function canUndoWithinWindow(createdAtIso: string, nowMs = Date.now()): boolean {
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) return false;
  return nowMs - createdMs <= AI_UNDO_WINDOW_MS;
}
