import test from "node:test";
import assert from "node:assert/strict";

import {
  CREATE_INDEXES,
  CREATE_TRANSACTIONS_TABLE,
  PAYMENT_METHODS,
  SCHEMA_STATEMENTS,
  SCHEMA_VERSION,
  TRANSACTION_CATEGORIES,
  isValidCategory,
  isValidPayment,
  validateTransaction,
} from "../finz/lib/db-schema.ts";
import type { NewTransaction } from "../finz/lib/db-schema.ts";

const validTransaction: NewTransaction = {
  occurredAt: "2026-11-26",
  description: "Kopi susu pagi",
  category: "Makan & Minum",
  payment: "QRIS",
  type: "expense",
  amount: 25000,
};

test("skema menyertakan tabel transaksi dan index", () => {
  assert.equal(SCHEMA_VERSION, 1);
  assert.match(CREATE_TRANSACTIONS_TABLE, /CREATE TABLE IF NOT EXISTS transactions/);
  assert.match(CREATE_TRANSACTIONS_TABLE, /amount INTEGER NOT NULL CHECK \(amount > 0\)/);
  assert.ok(CREATE_INDEXES.length >= 3);
  assert.equal(SCHEMA_STATEMENTS.length, CREATE_INDEXES.length + 1);
});

test("kategori dan metode pembayaran dikenali", () => {
  assert.ok(TRANSACTION_CATEGORIES.includes("Makan & Minum"));
  assert.ok(PAYMENT_METHODS.includes("QRIS"));
  assert.equal(isValidCategory("Tagihan"), true);
  assert.equal(isValidCategory("Tidak Ada"), false);
  assert.equal(isValidPayment("Transfer"), true);
  assert.equal(isValidPayment("Kripto"), false);
});

test("transaksi valid tidak menghasilkan error", () => {
  assert.deepEqual(validateTransaction(validTransaction), []);
});

test("transaksi tidak valid dilaporkan lengkap", () => {
  const invalid = {
    occurredAt: "bukan-tanggal",
    description: "  ",
    category: "Tidak Ada",
    payment: "Kripto",
    type: "transfer",
    amount: 0,
  } as unknown as Partial<NewTransaction>;

  const errors = validateTransaction(invalid);
  assert.equal(errors.length, 6);
});
