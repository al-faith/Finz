export const CSV_HEADER = [
  'tanggal',
  'jenis',
  'jumlah',
  'dompet',
  'ke dompet',
  'kategori',
  'deskripsi',
  'catatan',
] as const;

export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
  transfer: 'Transfer',
};

export function escapeCsvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows: readonly (readonly unknown[])[]): string {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export interface ExportTransactionLike {
  type: string;
  amount: number;
  walletId: string;
  toWalletId?: string | null;
  categoryId?: string | null;
  date: string;
  description: string;
  note?: string | null;
}

export interface ExportNamedDoc {
  id: string;
  name: string;
}

export function transactionCsvRows(
  transactions: readonly ExportTransactionLike[],
  wallets: readonly ExportNamedDoc[],
  categories: readonly ExportNamedDoc[],
): string[][] {
  const walletNames = new Map(wallets.map((wallet) => [wallet.id, wallet.name]));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  return transactions.map((transaction) => [
    transaction.date,
    TRANSACTION_TYPE_LABELS[transaction.type] ?? transaction.type,
    String(transaction.amount),
    walletNames.get(transaction.walletId) ?? '',
    transaction.toWalletId ? walletNames.get(transaction.toWalletId) ?? '' : '',
    transaction.categoryId ? categoryNames.get(transaction.categoryId) ?? '' : '',
    transaction.description,
    transaction.note ?? '',
  ]);
}

export function transactionCsv(
  transactions: readonly ExportTransactionLike[],
  wallets: readonly ExportNamedDoc[],
  categories: readonly ExportNamedDoc[],
): string {
  return toCsv([CSV_HEADER, ...transactionCsvRows(transactions, wallets, categories)]);
}
