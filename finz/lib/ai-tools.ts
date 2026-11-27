import { isValidCategory, isValidPayment, type PaymentMethod, type TransactionCategory, type TransactionType } from "./db-schema.ts";
import type { FinzToolCall, FinzToolExecutor, FinzUndoResult, FinancialContext, ToolTransactionItem } from "./ai-agent.ts";
import type {
  AiActionEntity,
  AiActionOperation,
  AiActionSnapshot,
  CategoryRecord,
  CreateTransactionInput,
  FinzStorageAdapter,
  GoalRecord,
  StoredTransaction,
  TransactionFilters,
  UpdateTransactionInput,
} from "./storage.ts";

export interface FinancialAnalysis {
  timeframe: string;
  startDate: string | null;
  endDate: string;
  income: number;
  expense: number;
  netCashFlow: number;
  totalBalance: number;
  savingsRate: number | null;
  averageDailyExpense: number;
  projectedMonthlyExpense: number;
  safeSpendableAmount: number;
  daysRemainingInMonth: number;
  transactionCount: number;
  largestExpenseCategory: { category: string; amount: number } | null;
  categorySpending: Array<{ category: string; amount: number }>;
}

export interface FinzTableWidget {
  widgetType: "table";
  title: string;
  columns: readonly ["Tanggal", "Keterangan", "Kategori", "Metode", "Tipe", "Nominal"];
  rows: Array<{ id: number; date: string; description: string; category: string; payment: string; type: TransactionType; amount: number }>;
  groupBy: string;
  totals: { income: number; expense: number; netCashFlow: number };
}

export interface FinzChartWidget {
  widgetType: "chart";
  chartType: "pie" | "bar" | "line";
  metric: string;
  title: string;
  labels: string[];
  datasets: Array<{ label: string; values: number[]; type: "income" | "expense" | "cash_flow" | "budget" }>;
}

export interface TransactionCardWidget {
  widgetType: "transaction_card";
  title: string;
  transactions: StoredTransaction[];
  actionId?: string;
}

export interface TransactionMutationResult {
  status: "created" | "updated" | "deleted" | "confirmation_required" | "not_found" | "ambiguous";
  transactions?: StoredTransaction[];
  candidates?: StoredTransaction[];
  actionId?: string;
  message: string;
}

export interface GoalMutationResult {
  status: "created" | "updated";
  goal?: GoalRecord;
  category?: CategoryRecord;
  actionId?: string;
  message: string;
}

export interface FinzToolExecutorOptions {
  storage: FinzStorageAdapter;
  userId: string;
  /** Current time can be injected for deterministic tests and mobile clocks. */
  now?: Date | (() => Date);
}

function currentDate(value?: Date | (() => Date)): Date {
  const date = typeof value === "function" ? value() : value ?? new Date();
  return new Date(date.getTime());
}

function isoDay(date: Date): string {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString().slice(0, 10);
}

function fromIsoDay(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function monthStart(date: Date): Date { return new Date(date.getFullYear(), date.getMonth(), 1); }
function monthEnd(date: Date): Date { return new Date(date.getFullYear(), date.getMonth() + 1, 0); }
function addDays(date: Date, days: number): Date { const next = new Date(date); next.setDate(next.getDate() + days); return next; }

function rangeFor(timeframe: string | undefined, now: Date): { startDate?: string; endDate: string; label: string } {
  const today = isoDay(now);
  if (timeframe === "today") return { startDate: today, endDate: today, label: "hari ini" };
  if (timeframe === "this_week") {
    const day = now.getDay() || 7;
    return { startDate: isoDay(addDays(now, 1 - day)), endDate: isoDay(addDays(now, 7 - day)), label: "minggu ini" };
  }
  if (timeframe === "last_3_months") return { startDate: isoDay(new Date(now.getFullYear(), now.getMonth() - 2, 1)), endDate: isoDay(monthEnd(now)), label: "3 bulan terakhir" };
  if (timeframe === "all_time") return { endDate: today, label: "semua waktu" };
  return { startDate: isoDay(monthStart(now)), endDate: isoDay(monthEnd(now)), label: "bulan ini" };
}

function numeric(value: unknown): number | null {
  const result = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value.replace(/[.\s]/g, "").replace(",", ".")) : NaN;
  return Number.isFinite(result) ? Math.round(result) : null;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function validDate(value: unknown): string | undefined {
  const date = stringValue(value);
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : undefined;
}

function filterForDateRange(dateRange: string | undefined, now: Date): Pick<TransactionFilters, "startDate" | "endDate"> {
  if (!dateRange || dateRange === "this_month" || dateRange === "bulan_ini") return rangeFor("this_month", now);
  if (["today", "this_week", "last_3_months", "all_time"].includes(dateRange)) return rangeFor(dateRange, now);
  const match = dateRange.match(/^(\d{4}-\d{2}-\d{2})\s*(?:sampai|to|-)\s*(\d{4}-\d{2}-\d{2})$/i);
  if (match) return { startDate: match[1], endDate: match[2] };
  const day = validDate(dateRange);
  return day ? { startDate: day, endDate: day } : rangeFor("this_month", now);
}

function sum(rows: StoredTransaction[], type?: TransactionType): number {
  return rows.filter((row) => !type || row.type === type).reduce((total, row) => total + row.amount, 0);
}

function daysInRange(startDate: string | undefined, endDate: string, now: Date): number {
  const start = startDate ? fromIsoDay(startDate) : now;
  const end = fromIsoDay(endDate);
  return Math.max(1, Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1);
}

function categoryTotals(rows: StoredTransaction[]): Array<{ category: string; amount: number }> {
  const map = new Map<string, number>();
  rows.filter((row) => row.type === "expense").forEach((row) => map.set(row.category, (map.get(row.category) ?? 0) + row.amount));
  return [...map.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

/** Uses persisted data only; no estimated balances are returned as facts. */
export function calculateFinancialAnalysis(
  transactions: StoredTransaction[],
  timeframe = "this_month",
  now = new Date(),
): FinancialAnalysis {
  const range = rangeFor(timeframe, now);
  const rows = transactions.filter((row) => (!range.startDate || row.occurredAt >= range.startDate) && row.occurredAt <= range.endDate);
  const income = sum(rows, "income");
  const expense = sum(rows, "expense");
  const totalBalance = sum(transactions, "income") - sum(transactions, "expense");
  const calendarDays = daysInRange(range.startDate, range.endDate, now);
  const averageDailyExpense = Math.round(expense / calendarDays);
  const lastDay = monthEnd(now).getDate();
  const daysRemainingInMonth = Math.max(0, lastDay - now.getDate());
  const projectedMonthlyExpense = timeframe === "this_month" ? Math.round(expense + averageDailyExpense * daysRemainingInMonth) : expense;
  const safeSpendableAmount = Math.max(0, totalBalance - averageDailyExpense * daysRemainingInMonth);
  const spending = categoryTotals(rows);
  return {
    timeframe: range.label,
    startDate: range.startDate ?? null,
    endDate: range.endDate,
    income,
    expense,
    netCashFlow: income - expense,
    totalBalance,
    savingsRate: income > 0 ? Math.round(((income - expense) / income) * 10000) / 100 : null,
    averageDailyExpense,
    projectedMonthlyExpense,
    safeSpendableAmount,
    daysRemainingInMonth,
    transactionCount: rows.length,
    largestExpenseCategory: spending[0] ?? null,
    categorySpending: spending,
  };
}

function normalizeToolTransaction(item: ToolTransactionItem): { occurredAt: string; description: string; category: TransactionCategory; payment: PaymentMethod; type: TransactionType; amount: number; note: string | null } {
  if (!isValidCategory(item.category)) throw new Error(`Kategori tidak dikenali: ${String(item.category)}`);
  if (!isValidPayment(item.payment_method)) throw new Error(`Metode pembayaran tidak dikenali: ${String(item.payment_method)}`);
  const amount = numeric(item.amount);
  const occurredAt = validDate(item.transaction_date);
  if (!amount || amount <= 0 || !occurredAt || !item.description.trim() || (item.type !== "income" && item.type !== "expense")) throw new Error("Data transaksi dari AI tidak lengkap atau tidak valid");
  return { occurredAt, description: item.description.trim(), category: item.category, payment: item.payment_method, type: item.type, amount, note: item.note ?? null };
}

function matchingTransactions(query: string, rows: StoredTransaction[]): StoredTransaction[] {
  const lower = query.toLowerCase().trim();
  const idMatch = lower.match(/(?:id\s*)?(\d{6,})/);
  if (idMatch) return rows.filter((row) => row.id === Number(idMatch[1]));
  const amount = lower.match(/(?:rp\s*)?(\d[\d.,]*)\s*(rb|ribu|jt|juta|k)?/i);
  const desiredAmount = amount ? numeric(`${amount[1]}${amount[2] ?? ""}`.replace(/(?:rb|ribu|jt|juta|k)$/i, "")) : null;
  const tokens = lower.split(/\s+/).filter((token) => token.length > 2 && !/^(yang|tadi|kemarin|transaksi|catatan|hapus|ubah|jadi|sebelumnya)$/.test(token));
  const ranked = rows.map((row) => {
    const haystack = `${row.description} ${row.category} ${row.payment} ${row.occurredAt}`.toLowerCase();
    let score = tokens.reduce((total, token) => total + (haystack.includes(token) ? 1 : 0), 0);
    if (desiredAmount && row.amount === desiredAmount) score += 3;
    return { row, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || b.row.id - a.row.id);
  if (!ranked.length) return [];
  const strongest = ranked[0].score;
  return ranked.filter((item) => item.score === strongest).map((item) => item.row);
}

function parseTransactionPatch(data: Record<string, unknown>): UpdateTransactionInput {
  const patch: UpdateTransactionInput = {};
  const description = stringValue(data.description); if (description) patch.description = description;
  const amount = numeric(data.amount); if (amount !== null) patch.amount = amount;
  const date = validDate(data.transaction_date); if (date) patch.occurredAt = date;
  if (isValidCategory(String(data.category ?? ""))) patch.category = data.category as TransactionCategory;
  if (isValidPayment(String(data.payment_method ?? ""))) patch.payment = data.payment_method as PaymentMethod;
  if (data.type === "income" || data.type === "expense") patch.type = data.type;
  if (data.note === null || typeof data.note === "string") patch.note = data.note;
  return patch;
}

function groupKey(date: string, groupBy: string): string {
  if (groupBy === "month") return date.slice(0, 7);
  if (groupBy === "week") { const dateObject = fromIsoDay(date); const start = addDays(dateObject, -((dateObject.getDay() + 6) % 7)); return isoDay(start); }
  return date;
}

function transactionTable(rows: StoredTransaction[], groupBy: string): FinzTableWidget {
  const income = sum(rows, "income"); const expense = sum(rows, "expense");
  const sorted = [...rows].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id);
  return { widgetType: "table", title: "Riwayat transaksi", columns: ["Tanggal", "Keterangan", "Kategori", "Metode", "Tipe", "Nominal"], rows: sorted.map((row) => ({ id: row.id, date: row.occurredAt, description: row.description, category: row.category, payment: row.payment, type: row.type, amount: row.amount })), groupBy, totals: { income, expense, netCashFlow: income - expense } };
}

function chartFor(rows: StoredTransaction[], categories: CategoryRecord[], chartType: "pie" | "bar" | "line", metric: string, rangeLabel: string): FinzChartWidget {
  if (metric === "category_spending" || (chartType === "pie" && metric === "expense")) {
    const values = categoryTotals(rows);
    return { widgetType: "chart", chartType: "pie", metric, title: `Pengeluaran per kategori (${rangeLabel})`, labels: values.map((value) => value.category), datasets: [{ label: "Pengeluaran", values: values.map((value) => value.amount), type: "expense" }] };
  }
  if (metric === "budget_progress") {
    const values = categories.filter((category) => category.monthlyBudgetLimit !== null).map((category) => ({ label: category.name, budget: category.monthlyBudgetLimit ?? 0, spent: rows.filter((row) => row.type === "expense" && row.category === category.name).reduce((total, row) => total + row.amount, 0) }));
    return { widgetType: "chart", chartType: "bar", metric, title: `Progres anggaran (${rangeLabel})`, labels: values.map((value) => value.label), datasets: [{ label: "Terpakai", values: values.map((value) => value.spent), type: "expense" }, { label: "Batas anggaran", values: values.map((value) => value.budget), type: "budget" }] };
  }
  const bucket = new Map<string, { income: number; expense: number }>();
  rows.forEach((row) => { const label = groupKey(row.occurredAt, chartType === "line" ? "day" : "month"); const value = bucket.get(label) ?? { income: 0, expense: 0 }; value[row.type] += row.amount; bucket.set(label, value); });
  const labels = [...bucket.keys()].sort(); const values = labels.map((label) => bucket.get(label)!);
  const datasets = metric === "income" ? [{ label: "Pemasukan", values: values.map((item) => item.income), type: "income" as const }] : metric === "expense" ? [{ label: "Pengeluaran", values: values.map((item) => item.expense), type: "expense" as const }] : [{ label: "Arus kas bersih", values: values.map((item) => item.income - item.expense), type: "cash_flow" as const }];
  return { widgetType: "chart", chartType, metric, title: `Arus kas (${rangeLabel})`, labels, datasets };
}

/** Builds an up-to-date context to send to the LLM without leaking any provider credentials. */
export async function loadFinancialContext(storage: FinzStorageAdapter, userId: string, now = new Date()): Promise<FinancialContext> {
  const [transactions, categories, goals] = await Promise.all([storage.listTransactions(userId), storage.listCategories(userId), storage.listGoals(userId)]);
  const analysis = calculateFinancialAnalysis(transactions, "this_month", now);
  return { userId, currency: "IDR", today: isoDay(now), transactions, categories, goals, analysis };
}

function transactionCreateInput(record: StoredTransaction): CreateTransactionInput {
  return {
    occurredAt: record.occurredAt,
    description: record.description,
    category: record.category,
    payment: record.payment,
    type: record.type,
    amount: record.amount,
    note: record.note,
  };
}

function transactionPatch(record: StoredTransaction): UpdateTransactionInput {
  return {
    occurredAt: record.occurredAt,
    description: record.description,
    category: record.category,
    payment: record.payment,
    type: record.type,
    amount: record.amount,
    note: record.note,
  };
}

interface NewAiAction {
  entity: AiActionEntity;
  operation: AiActionOperation;
  summary: string;
  before: AiActionSnapshot[];
  after: AiActionSnapshot[];
}

/** Executes AI tool calls against storage, records every mutation, and supports undo. */
export function createFinzToolExecutor(options: FinzToolExecutorOptions): FinzToolExecutor {
  const getNow = () => currentDate(options.now);
  const { storage, userId } = options;

  const recordAction = async (action: NewAiAction): Promise<string> => {
    const saved = await storage.appendAiAction(userId, action);
    return saved.id;
  };

  const execute = async (toolCall: FinzToolCall): Promise<unknown> => {
    const now = getNow();
    if (toolCall.name === "create_transactions") {
      const created = await storage.createTransactions(userId, toolCall.arguments.items.map(normalizeToolTransaction));
      const actionId = await recordAction({ entity: "transaction", operation: "create", summary: `${created.length} transaksi dicatat lewat chat`, before: [], after: created });
      return { widgetType: "transaction_card", title: `${created.length} transaksi berhasil dicatat`, transactions: created, actionId } satisfies TransactionCardWidget;
    }
    if (toolCall.name === "update_or_delete_transaction") {
      const all = await storage.listTransactions(userId); const matches = matchingTransactions(toolCall.arguments.query, all);
      if (!matches.length) return { status: "not_found", message: "Transaksi yang dimaksud belum ditemukan." } satisfies TransactionMutationResult;
      if (matches.length > 1) return { status: "ambiguous", candidates: matches.slice(0, 5), message: "Aku menemukan beberapa transaksi yang mirip. Sebutkan satu transaksi dengan lebih spesifik agar aman." } satisfies TransactionMutationResult;
      const target = matches[0];
      if (toolCall.arguments.action === "delete") {
        return { status: "confirmation_required", transactions: [target], message: `Aku belum menghapus apa pun. Konfirmasi dulu untuk menghapus “${target.description}” sebesar ${target.amount}.` } satisfies TransactionMutationResult;
      }
      const patch = parseTransactionPatch((toolCall.arguments.new_data ?? {}) as Record<string, unknown>);
      if (!Object.keys(patch).length) throw new Error("AI belum memberikan data perubahan transaksi");
      const updated = await storage.updateTransaction(userId, target.id, patch);
      if (!updated) return { status: "not_found", message: "Transaksi yang ingin diubah sudah tidak ditemukan." } satisfies TransactionMutationResult;
      const actionId = await recordAction({ entity: "transaction", operation: "update", summary: `Transaksi “${target.description}” diperbarui`, before: [target], after: [updated] });
      return { status: "updated", transactions: [updated], actionId, message: "Transaksi berhasil diperbarui." } satisfies TransactionMutationResult;
    }
    if (toolCall.name === "render_data_table") {
      const filters = toolCall.arguments.filters ?? {}; const range = filterForDateRange(filters.date_range, now);
      const rows = await storage.listTransactions(userId, { ...range, type: filters.type, search: filters.search, category: isValidCategory(filters.category ?? "") ? filters.category as TransactionCategory : undefined });
      return transactionTable(rows, toolCall.arguments.group_by ?? "none");
    }
    if (toolCall.name === "render_chart") {
      const range = filterForDateRange(toolCall.arguments.date_range, now); const [rows, categories] = await Promise.all([storage.listTransactions(userId, range), storage.listCategories(userId)]);
      return chartFor(rows, categories, toolCall.arguments.chart_type, toolCall.arguments.metric, toolCall.arguments.date_range ?? "bulan ini");
    }
    if (toolCall.name === "manage_budget_and_goals") {
      const details = toolCall.arguments.details; const action = toolCall.arguments.action;
      if (action === "create_budget" || action === "update_budget") {
        const name = stringValue(details.category) ?? stringValue(details.name); const limit = numeric(details.monthly_budget_limit ?? details.monthlyBudgetLimit ?? details.amount);
        if (!name || !isValidCategory(name) || limit === null || limit < 0) throw new Error("Kategori atau batas anggaran tidak valid");
        const current = (await storage.listCategories(userId)).find((category) => category.name === name);
        const category = await storage.upsertCategory(userId, { name, type: current?.type ?? (name === "Gaji" || name === "Penghasilan lain" ? "income" : "expense"), icon: current?.icon ?? "●", monthlyBudgetLimit: limit });
        const actionId = await recordAction({ entity: "category", operation: current ? "update" : "create", summary: `Anggaran ${name} diatur`, before: current ? [current] : [], after: [category] });
        return { status: "updated", category, actionId, message: `Anggaran ${name} berhasil diatur.` } satisfies GoalMutationResult;
      }
      if (action === "create_goal") {
        const title = stringValue(details.title); const targetAmount = numeric(details.target_amount ?? details.targetAmount); const currentAmount = numeric(details.current_amount ?? details.currentAmount) ?? 0;
        if (!title || targetAmount === null) throw new Error("Judul dan nominal target wajib diisi");
        const goal = await storage.createGoal(userId, { title, targetAmount, currentAmount, deadline: validDate(details.deadline) ?? null, status: details.status === "completed" || details.status === "paused" || details.status === "cancelled" ? details.status : "active" });
        const actionId = await recordAction({ entity: "goal", operation: "create", summary: `Target “${goal.title}” dibuat`, before: [], after: [goal] });
        return { status: "created", goal, actionId, message: `Target ${goal.title} berhasil dibuat.` } satisfies GoalMutationResult;
      }
      const id = stringValue(details.id); if (!id) throw new Error("ID target diperlukan untuk memperbarui target");
      const current = (await storage.listGoals(userId)).find((goal) => goal.id === id) ?? null;
      if (!current) throw new Error("Target tidak ditemukan");
      const patch: Partial<Omit<GoalRecord, "id" | "userId" | "createdAt" | "updatedAt">> = {};
      const title = stringValue(details.title); const targetAmount = numeric(details.target_amount ?? details.targetAmount); const currentAmount = numeric(details.current_amount ?? details.currentAmount); const deadline = validDate(details.deadline);
      if (title) patch.title = title; if (targetAmount !== null) patch.targetAmount = targetAmount; if (currentAmount !== null) patch.currentAmount = currentAmount; if (deadline) patch.deadline = deadline; if (details.status === "active" || details.status === "completed" || details.status === "paused" || details.status === "cancelled") patch.status = details.status;
      const goal = await storage.updateGoal(userId, id, patch); if (!goal) throw new Error("Target tidak ditemukan");
      const actionId = await recordAction({ entity: "goal", operation: "update", summary: `Target “${goal.title}” diperbarui`, before: [current], after: [goal] });
      return { status: "updated", goal, actionId, message: `Target ${goal.title} berhasil diperbarui.` } satisfies GoalMutationResult;
    }
    const all = await storage.listTransactions(userId); return calculateFinancialAnalysis(all, toolCall.arguments.timeframe, now);
  };

  const confirm = async (toolCall: FinzToolCall, targetId: number): Promise<unknown> => {
    if (toolCall.name !== "update_or_delete_transaction" || toolCall.arguments.action !== "delete") throw new Error("Konfirmasi ini hanya berlaku untuk penghapusan transaksi");
    const target = (await storage.listTransactions(userId)).find((transaction) => transaction.id === targetId);
    if (!target) return { status: "not_found", message: "Transaksi yang ingin dihapus sudah tidak ditemukan." } satisfies TransactionMutationResult;
    await storage.deleteTransaction(userId, target.id);
    const actionId = await recordAction({ entity: "transaction", operation: "delete", summary: `Transaksi “${target.description}” dihapus`, before: [target], after: [] });
    return { status: "deleted", transactions: [target], actionId, message: "Transaksi berhasil dihapus." } satisfies TransactionMutationResult;
  };

  const undo = async (actionId: string): Promise<FinzUndoResult> => {
    const action = (await storage.listAiActions(userId, 100)).find((item) => item.id === actionId);
    if (!action) return { status: "not_found", message: "Catatan aksi AI tidak ditemukan." };
    if (action.status !== "applied") return { status: "not_undoable", message: "Aksi ini sudah diurungkan." };

    if (action.entity === "transaction") {
      const before = action.before as StoredTransaction[];
      const after = action.after as StoredTransaction[];
      if (action.operation === "create") {
        for (const record of after) await storage.deleteTransaction(userId, record.id);
      } else if (action.operation === "update") {
        for (const record of after) {
          const previous = before.find((item) => item.id === record.id);
          if (previous) {
            const restored = await storage.updateTransaction(userId, record.id, transactionPatch(previous));
            if (!restored) throw new Error("Transaksi tidak dapat dikembalikan karena sudah dihapus.");
          }
        }
      } else {
        await storage.createTransactions(userId, before.map(transactionCreateInput));
      }
    } else if (action.entity === "category") {
      const before = action.before[0] as CategoryRecord | undefined;
      const after = action.after[0] as CategoryRecord | undefined;
      if (action.operation === "create") {
        if (after) await storage.deleteCategory(userId, after.id);
      } else if (before) {
        await storage.upsertCategory(userId, { name: before.name, type: before.type, icon: before.icon, monthlyBudgetLimit: before.monthlyBudgetLimit });
      } else {
        return { status: "not_undoable", message: "Data anggaran sebelumnya tidak tersedia." };
      }
    } else {
      const before = action.before[0] as GoalRecord | undefined;
      const after = action.after[0] as GoalRecord | undefined;
      if (action.operation === "create") {
        if (after) await storage.deleteGoal(userId, after.id);
      } else if (before) {
        const restored = await storage.updateGoal(userId, before.id, { title: before.title, targetAmount: before.targetAmount, currentAmount: before.currentAmount, deadline: before.deadline, status: before.status });
        if (!restored) throw new Error("Target tidak dapat dikembalikan karena sudah dihapus.");
      } else {
        return { status: "not_undoable", message: "Data target sebelumnya tidak tersedia." };
      }
    }

    await storage.markAiActionUndone(userId, action.id);
    return { status: "undone", message: `Aksi dibatalkan: ${action.summary}.` };
  };

  return Object.assign(execute, { confirm, undo });
}
