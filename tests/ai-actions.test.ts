import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import type { FinzToolCall } from "../finz/lib/ai-agent.ts";
import { createFinzToolExecutor, type TransactionCardWidget, type TransactionMutationResult } from "../finz/lib/ai-tools.ts";
import { createFinzStorage, type StorageLike } from "../finz/lib/storage.ts";

class MapStorage implements StorageLike {
  private readonly values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
  removeItem(key: string): void { this.values.delete(key); }
}

async function setup() {
  const storage = createFinzStorage({ storage: new MapStorage() });
  const userId = "test-user";
  await storage.ensureDefaultCategories(userId);
  const executor = createFinzToolExecutor({ storage, userId, now: new Date("2026-11-27T03:00:00Z") });
  return { storage, userId, executor };
}

function createCall(description = "Kopi"): FinzToolCall {
  return {
    id: "call_create",
    name: "create_transactions",
    arguments: {
      items: [{
        type: "expense",
        amount: 25000,
        category: "Makan & Minum",
        description,
        payment_method: "QRIS",
        transaction_date: "2026-11-27",
      }],
    },
  };
}

test("tambah transaksi langsung tercatat dan bisa diurungkan", async () => {
  const { storage, userId, executor } = await setup();
  const result = await executor(createCall()) as TransactionCardWidget;

  assert.equal(result.widgetType, "transaction_card");
  assert.equal(result.transactions[0]?.amount, 25000);
  assert.ok(result.actionId);
  assert.equal((await storage.listTransactions(userId)).length, 1);
  assert.equal((await storage.listAiActions(userId))[0]?.operation, "create");

  const undo = await executor.undo(result.actionId!);
  assert.equal(undo.status, "undone");
  assert.equal((await storage.listTransactions(userId)).length, 0);
  assert.equal((await storage.listAiActions(userId))[0]?.status, "undone");
});

test("hapus hanya berubah setelah konfirmasi dan bisa diurungkan", async () => {
  const { storage, userId, executor } = await setup();
  await executor(createCall());
  const [transaction] = await storage.listTransactions(userId);
  assert.ok(transaction);

  const deleteCall: FinzToolCall = {
    id: "call_delete",
    name: "update_or_delete_transaction",
    arguments: { query: "Kopi", action: "delete" },
  };
  const preview = await executor(deleteCall) as TransactionMutationResult;
  assert.equal(preview.status, "confirmation_required");
  assert.equal((await storage.listTransactions(userId)).length, 1);
  assert.equal((await storage.listAiActions(userId)).length, 1);

  const confirmed = await executor.confirm(deleteCall, transaction.id) as TransactionMutationResult;
  assert.equal(confirmed.status, "deleted");
  assert.ok(confirmed.actionId);
  assert.equal((await storage.listTransactions(userId)).length, 0);

  const undo = await executor.undo(confirmed.actionId!);
  assert.equal(undo.status, "undone");
  assert.equal((await storage.listTransactions(userId)).length, 1);
});

test("ubah transaksi langsung dan undo mengembalikan nilai lama", async () => {
  const { storage, userId, executor } = await setup();
  await executor(createCall());

  const updateCall: FinzToolCall = {
    id: "call_update",
    name: "update_or_delete_transaction",
    arguments: { query: "Kopi", action: "update", new_data: { amount: 30000 } },
  };
  const updated = await executor(updateCall) as TransactionMutationResult;
  assert.equal(updated.status, "updated");
  assert.equal((await storage.listTransactions(userId))[0]?.amount, 30000);
  assert.ok(updated.actionId);

  const undo = await executor.undo(updated.actionId!);
  assert.equal(undo.status, "undone");
  assert.equal((await storage.listTransactions(userId))[0]?.amount, 25000);
});

test("target ambigu tidak mengubah data", async () => {
  const { storage, userId, executor } = await setup();
  await executor(createCall("Kopi pagi"));
  await executor(createCall("Kopi sore"));

  const deleteCall: FinzToolCall = {
    id: "call_ambiguous",
    name: "update_or_delete_transaction",
    arguments: { query: "Kopi", action: "delete" },
  };
  const preview = await executor(deleteCall) as TransactionMutationResult;
  assert.equal(preview.status, "ambiguous");
  assert.equal((await storage.listTransactions(userId)).length, 2);
  assert.equal((await storage.listAiActions(userId)).length, 2);
});

test("anggaran dari AI tercatat dan bisa diurungkan", async () => {
  const { storage, userId, executor } = await setup();
  const budgetCall: FinzToolCall = {
    id: "call_budget",
    name: "manage_budget_and_goals",
    arguments: { action: "create_budget", details: { category: "Transportasi", amount: 150000 } },
  };
  const result = await executor(budgetCall) as { actionId?: string; status: string };
  assert.equal(result.status, "updated");
  assert.ok(result.actionId);
  assert.equal((await storage.listCategories(userId)).find((item) => item.name === "Transportasi")?.monthlyBudgetLimit, 150000);

  const undo = await executor.undo(result.actionId!);
  assert.equal(undo.status, "undone");
  assert.equal((await storage.listCategories(userId)).find((item) => item.name === "Transportasi")?.monthlyBudgetLimit, null);
});

test("aksi yang sudah diurungkan tidak bisa diurungkan dua kali", async () => {
  const { executor } = await setup();
  const created = await executor(createCall()) as TransactionCardWidget;
  assert.ok(created.actionId);
  assert.equal((await executor.undo(created.actionId!)).status, "undone");
  assert.equal((await executor.undo(created.actionId!)).status, "not_undoable");
});

test("kode AI client tidak memanggil LLM atau menyimpan API key", () => {
  for (const file of ["../finz/lib/ai-agent.ts", "../finz/lib/ai-tools.ts", "../src/finz/ChatView.tsx"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /fetch\s*\(|api[_-]?key|authorization/i, file);
    assert.doesNotMatch(source, /generativelanguage|openrouter|openai/i, file);
  }
});
