import type { ParsedTransaction } from "../lib/transaction-parser.ts";

export interface TransactionConfirmCardOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  currency?: (value: number) => string;
}

export interface TransactionConfirmHandlers {
  onConfirm?: (transactions: ParsedTransaction[]) => void;
  onCancel?: () => void;
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function renderTransactionConfirmCard(
  transactions: ParsedTransaction[],
  options: TransactionConfirmCardOptions = {},
): string {
  const title = options.title ?? `${transactions.length} transaksi siap dicatat`;
  const confirmLabel = options.confirmLabel ?? "Konfirmasi";
  const cancelLabel = options.cancelLabel ?? "Batal";
  const currency = options.currency ?? formatRupiah;

  const rows = transactions
    .map((transaction) => {
      const sign = transaction.type === "income" ? "+" : "−";
      return `<li class="transaction-row" data-transaction-id="${Number(transaction.id)}">
        <span class="transaction-icon">${escapeHtml(transaction.icon)}</span>
        <div class="transaction-copy">
          <strong>${escapeHtml(transaction.description)}</strong>
          <small>${escapeHtml(transaction.category)} · ${escapeHtml(transaction.payment)}</small>
        </div>
        <b class="amount ${transaction.type}">${sign}${escapeHtml(currency(transaction.amount))}</b>
      </li>`;
    })
    .join("");

  const body = transactions.length
    ? `<ul class="transaction-rows">${rows}</ul>`
    : `<p class="empty-state">Belum ada transaksi untuk dikonfirmasi.</p>`;

  return `<div class="transaction-card-widget transaction-confirm-card">
    <div class="widget-title"><span>✓</span><strong>${escapeHtml(title)}</strong></div>
    ${body}
    <div class="widget-actions">
      <button type="button" class="ghost-button" data-action="cancel">${escapeHtml(cancelLabel)}</button>
      <button type="button" class="primary-button" data-action="confirm"${transactions.length ? "" : " disabled"}>${escapeHtml(confirmLabel)}</button>
    </div>
  </div>`;
}

export function mountTransactionConfirmCard(
  container: HTMLElement,
  transactions: ParsedTransaction[],
  options: TransactionConfirmCardOptions = {},
  handlers: TransactionConfirmHandlers = {},
): HTMLElement {
  container.innerHTML = renderTransactionConfirmCard(transactions, options);

  const confirmButton = container.querySelector<HTMLButtonElement>('[data-action="confirm"]');
  const cancelButton = container.querySelector<HTMLButtonElement>('[data-action="cancel"]');

  confirmButton?.addEventListener("click", () => handlers.onConfirm?.(transactions));
  cancelButton?.addEventListener("click", () => handlers.onCancel?.());

  return container;
}
