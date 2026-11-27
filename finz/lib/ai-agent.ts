import { parseTransactions } from "./transaction-parser.ts";
import type { TransactionCategory, TransactionType } from "./db-schema.ts";
import type { CategoryRecord, ChatLogRecord, GoalRecord, StoredTransaction } from "./storage.ts";

export type FinzToolName = "create_transactions" | "update_or_delete_transaction" | "render_data_table" | "render_chart" | "manage_budget_and_goals" | "get_financial_analysis";
export interface ToolTransactionItem { type: TransactionType; amount: number; category: TransactionCategory; description: string; payment_method: string; transaction_date: string; note?: string | null; }
export interface FinzToolArguments {
  create_transactions: { items: ToolTransactionItem[] };
  update_or_delete_transaction: { query: string; action: "update" | "delete"; new_data?: Partial<ToolTransactionItem> };
  render_data_table: { filters?: { date_range?: string; category?: string; type?: TransactionType; search?: string }; group_by?: "day" | "week" | "month" | "category" | "payment_method" | "none" };
  render_chart: { chart_type: "pie" | "bar" | "line"; metric: "income" | "expense" | "cash_flow" | "category_spending" | "budget_progress"; date_range?: string };
  manage_budget_and_goals: { action: "create_budget" | "update_budget" | "create_goal" | "update_goal"; details: Record<string, unknown> };
  get_financial_analysis: { timeframe: "today" | "this_week" | "this_month" | "last_3_months" | "all_time" | string };
}
export type FinzToolCall = { [Name in FinzToolName]: { id: string; name: Name; arguments: FinzToolArguments[Name] } }[FinzToolName];

export interface FinancialContext { userId: string; currency?: "IDR"; today?: string; transactions?: StoredTransaction[]; categories?: CategoryRecord[]; goals?: GoalRecord[]; analysis?: unknown; }
export interface FinzAgentRequest { message: string; financialContext: FinancialContext; conversation?: ChatLogRecord[]; signal?: AbortSignal; }
export interface FinzAgentResponse { message: string; toolCalls: FinzToolCall[]; provider: string; model: string; usedFallback: boolean; }
/** Contract for the backend assistant and the offline local parser. */
export interface FinzResponder { respond(request: FinzAgentRequest): Promise<FinzAgentResponse>; }
export interface FinzUndoResult { status: "undone" | "not_found" | "not_undoable"; message: string; }

/**
 * Tool calls are executed in the app so the user's data never has to be trusted to
 * the model. Implementations can preview destructive actions and undo applied ones.
 */
export interface FinzToolExecutor {
  (toolCall: FinzToolCall): Promise<unknown>;
  confirm(toolCall: FinzToolCall, targetId: number): Promise<unknown>;
  undo(actionId: string): Promise<FinzUndoResult>;
}

function fallbackResponse(message: string, context: FinancialContext): FinzAgentResponse {
  const parsed = parseTransactions(message, { date: context.today ?? new Date().toISOString().slice(0, 10) });
  if (parsed.length) {
    const items: ToolTransactionItem[] = parsed.map((item) => ({ type: item.type, amount: item.amount, category: item.category, description: item.description, payment_method: item.payment, transaction_date: item.occurredAt }));
    return { message: `Siap, aku menemukan ${items.length} transaksi untuk dicatat.`, toolCalls: [{ id: "fallback_create", name: "create_transactions", arguments: { items } }], provider: "fallback", model: "local-parser", usedFallback: true };
  }
  const lower = message.toLowerCase();
  if (/(tabel|riwayat|daftar transaksi)/.test(lower)) return { message: "Siap, ini riwayat yang kamu minta.", toolCalls: [{ id: "fallback_table", name: "render_data_table", arguments: { filters: {}, group_by: "none" } }], provider: "fallback", model: "local-router", usedFallback: true };
  if (/(grafik|diagram|chart)/.test(lower)) return { message: "Siap, aku tampilkan grafik arus kas agar lebih mudah dibaca.", toolCalls: [{ id: "fallback_chart", name: "render_chart", arguments: { chart_type: "line", metric: "cash_flow", date_range: "this_month" } }], provider: "fallback", model: "local-router", usedFallback: true };
  if (/(anggaran|budget|target|dana darurat|tabung|saran|aman|cicil)/.test(lower)) return { message: "Aku akan cek kondisi finansialmu dulu agar sarannya tetap realistis.", toolCalls: [{ id: "fallback_analysis", name: "get_financial_analysis", arguments: { timeframe: "this_month" } }], provider: "fallback", model: "local-router", usedFallback: true };
  return { message: "Aku siap bantu mencatat transaksi, mengecek ringkasan, atau menyusun rencana keuanganmu. Ceritakan saja dengan santai, ya.", toolCalls: [], provider: "fallback", model: "local-router", usedFallback: true };
}

/** Offline helper only: never calls an LLM and never reads provider credentials. */
export function createLocalFinzResponder(): FinzResponder {
  return { async respond(request) { return fallbackResponse(request.message, request.financialContext); } };
}
