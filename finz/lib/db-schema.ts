export const SCHEMA_VERSION = 1;

export const TRANSACTION_CATEGORIES = [
  "Makan & Minum",
  "Transportasi",
  "Belanja",
  "Hiburan",
  "Tagihan",
  "Gaji",
  "Penghasilan lain",
  "Lainnya",
] as const;

export type TransactionCategory = (typeof TRANSACTION_CATEGORIES)[number];

export const PAYMENT_METHODS = ["QRIS", "Cash", "Transfer", "Debit", "OVO", "Lainnya"] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type TransactionType = "income" | "expense";

export interface TransactionRecord {
  id: number;
  occurredAt: string;
  description: string;
  category: TransactionCategory;
  payment: PaymentMethod;
  type: TransactionType;
  amount: number;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export type NewTransaction = Omit<TransactionRecord, "id" | "createdAt" | "updatedAt"> & {
  note?: string | null;
};

export const CREATE_TRANSACTIONS_TABLE = `CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  occurred_at TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  payment TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`;

export const CREATE_INDEXES: readonly string[] = [
  `CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at ON transactions (occurred_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions (category)`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions (type)`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_payment ON transactions (payment)`,
];

export const SCHEMA_STATEMENTS: readonly string[] = [CREATE_TRANSACTIONS_TABLE, ...CREATE_INDEXES];

export function isValidCategory(value: string): value is TransactionCategory {
  return (TRANSACTION_CATEGORIES as readonly string[]).includes(value);
}

export function isValidPayment(value: string): value is PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(value);
}

export function validateTransaction(input: Partial<NewTransaction>): string[] {
  const errors: string[] = [];

  if (!input.description || !input.description.trim()) {
    errors.push("description wajib diisi");
  }

  if (!input.occurredAt || Number.isNaN(Date.parse(input.occurredAt))) {
    errors.push("occurredAt harus berupa tanggal yang valid");
  }

  if (input.type !== "income" && input.type !== "expense") {
    errors.push("type harus income atau expense");
  }

  if (typeof input.amount !== "number" || !Number.isInteger(input.amount) || input.amount <= 0) {
    errors.push("amount harus bilangan bulat positif");
  }

  if (!input.category || !isValidCategory(input.category)) {
    errors.push("category tidak dikenali");
  }

  if (!input.payment || !isValidPayment(input.payment)) {
    errors.push("payment tidak dikenali");
  }

  return errors;
}
