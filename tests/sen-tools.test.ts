import test from 'node:test';
import assert from 'node:assert/strict';

import { fitReceiptDimensions, MAX_RECEIPT_SIDE_PX } from '../src/ai/image-compress.ts';
import {
  AI_UNDO_WINDOW_MS,
  buildFinancialContext,
  canUndoWithinWindow,
  planToolCalls,
} from '../src/ai/sen-tools.ts';
import { DEMO_SNAPSHOT } from '../src/data/demo-data.ts';
import { compactContext, responseFromGemini } from '../worker/src/index.js';

test('buildFinancialContext menghitung angka deterministik dan mengecualikan saldo awal', () => {
  const ctx = buildFinancialContext(DEMO_SNAPSHOT);
  assert.equal(ctx.today, DEMO_SNAPSHOT.today);
  assert.equal(ctx.wallets.length, DEMO_SNAPSHOT.wallets.length);
  assert.equal(ctx.categories.length, DEMO_SNAPSHOT.categories.length);
  assert.ok(Number.isSafeInteger(ctx.summary.availableBalance));
  assert.ok(Number.isSafeInteger(ctx.summary.monthExpense));
  assert.ok(ctx.recentTransactions.every((item) => item.id.length > 0));
});

test('planToolCalls: 1 transaksi jelas dieksekusi langsung (mode auto) dengan source=ai', () => {
  const wallet = DEMO_SNAPSHOT.wallets[0];
  const category = DEMO_SNAPSHOT.categories.find((item) => item.type === 'expense')!;
  const plan = planToolCalls(
    [{
      id: 'call_1',
      name: 'add_transactions',
      arguments: {
        items: [{
          type: 'expense',
          amount: 25000,
          description: 'Kopi sore',
          date: DEMO_SNAPSHOT.today,
          walletId: wallet.id,
          categoryId: category.id,
        }],
      },
    }],
    DEMO_SNAPSHOT,
  );

  assert.equal(plan.mode, 'auto');
  assert.equal(plan.operations.length, 1);
  assert.equal(plan.operations[0].kind, 'add_transaction');
  if (plan.operations[0].kind === 'add_transaction') {
    assert.equal(plan.operations[0].input.source, 'ai');
    assert.equal(plan.operations[0].input.amount, 25000);
    assert.equal(plan.operations[0].input.walletId, wallet.id);
    assert.equal(plan.operations[0].input.categoryId, category.id);
  }
});

test('planToolCalls: aksi massal (>1 transaksi) wajib mode confirm', () => {
  const wallet = DEMO_SNAPSHOT.wallets[0];
  const category = DEMO_SNAPSHOT.categories.find((item) => item.type === 'expense')!;
  const plan = planToolCalls(
    [{
      id: 'call_2',
      name: 'add_transactions',
      arguments: {
        items: [
          { type: 'expense', amount: 18000, description: 'Nasi padang', date: DEMO_SNAPSHOT.today, walletId: wallet.id, categoryId: category.id },
          { type: 'expense', amount: 12000, description: 'Es teh', date: DEMO_SNAPSHOT.today, walletId: wallet.id, categoryId: category.id },
        ],
      },
    }],
    DEMO_SNAPSHOT,
  );

  assert.equal(plan.mode, 'confirm');
  assert.equal(plan.operations.length, 2);
});

test('planToolCalls: delete_transactions dan withdraw_from_goal selalu wajib mode confirm', () => {
  const tx = DEMO_SNAPSHOT.transactions[0];
  const delPlan = planToolCalls(
    [{
      id: 'call_del',
      name: 'delete_transactions',
      arguments: { transactionIds: [tx.id], reason: 'Hapus transaksi makan siang' },
    }],
    DEMO_SNAPSHOT,
  );
  assert.equal(delPlan.mode, 'confirm');
  assert.equal(delPlan.operations.length, 1);
  assert.equal(delPlan.operations[0].kind, 'delete_transaction');

  const goal = DEMO_SNAPSHOT.savingsGoals[0];
  const wallet = DEMO_SNAPSHOT.wallets[0];
  const withdrawPlan = planToolCalls(
    [{
      id: 'call_wd',
      name: 'withdraw_from_goal',
      arguments: { goalId: goal.id, toWalletId: wallet.id, amount: 100000, date: DEMO_SNAPSHOT.today },
    }],
    DEMO_SNAPSHOT,
  );
  assert.equal(withdrawPlan.mode, 'confirm');
  assert.equal(withdrawPlan.operations.length, 1);
  assert.equal(withdrawPlan.operations[0].kind, 'withdraw_goal');
});

test('planToolCalls menolak nominal pecahan/negatif dan transfer ke dompet sama', () => {
  const wallet = DEMO_SNAPSHOT.wallets[0];
  const plan = planToolCalls(
    [{
      id: 'call_bad',
      name: 'add_transactions',
      arguments: {
        items: [
          { type: 'expense', amount: -500, description: 'Minus', date: DEMO_SNAPSHOT.today, walletId: wallet.id },
          { type: 'transfer', amount: 10000, description: 'Sama', date: DEMO_SNAPSHOT.today, walletId: wallet.id, toWalletId: wallet.id },
        ],
      },
    }],
    DEMO_SNAPSHOT,
  );
  assert.equal(plan.operations.length, 0);
  assert.ok(plan.warnings.length >= 2);
});

test('canUndoWithinWindow hanya aktif selama 30 hari', () => {
  const now = Date.UTC(2026, 11, 10, 12, 0, 0);
  const inside = new Date(now - AI_UNDO_WINDOW_MS + 60_000).toISOString();
  const expired = new Date(now - AI_UNDO_WINDOW_MS - 60_000).toISOString();
  assert.equal(canUndoWithinWindow(inside, now), true);
  assert.equal(canUndoWithinWindow(expired, now), false);
});

test('worker compactContext dan responseFromGemini memproses format v2 dengan aman', () => {
  const ctx = compactContext(buildFinancialContext(DEMO_SNAPSHOT));
  assert.equal(ctx.currency, 'IDR');
  assert.equal(ctx.wallets.length, DEMO_SNAPSHOT.wallets.length);

  const parsed = responseFromGemini({
    modelVersion: 'gemini-2.5-flash',
    candidates: [{
      content: {
        parts: [
          { text: 'Oke, aku catat kopi 25rb ya.' },
          { functionCall: { name: 'add_transactions', args: { items: [{ type: 'expense', amount: 25000 }] } } },
          { functionCall: { name: 'unknown_tool', args: {} } },
        ],
      },
    }],
  }, 'gemini-2.5-flash');

  assert.equal(parsed.toolCalls.length, 1);
  assert.equal(parsed.toolCalls[0].name, 'add_transactions');
  assert.match(parsed.message, /kopi 25rb/i);
});

test('planToolCalls dengan forceConfirm (foto struk) memaksa konfirmasi walau hanya 1 transaksi', () => {
  const wallet = DEMO_SNAPSHOT.wallets[0];
  const category = DEMO_SNAPSHOT.categories.find((item) => item.type === 'expense')!;
  const plan = planToolCalls(
    [{
      id: 'call_receipt',
      name: 'add_transactions',
      arguments: {
        items: [{
          type: 'expense',
          amount: 42000,
          description: 'Indomaret',
          date: DEMO_SNAPSHOT.today,
          walletId: wallet.id,
          categoryId: category.id,
        }],
      },
    }],
    DEMO_SNAPSHOT,
    { forceConfirm: true },
  );
  assert.equal(plan.mode, 'confirm');
  assert.equal(plan.operations.length, 1);
});

test('fitReceiptDimensions menjaga sisi terpanjang maks 1280px secara proporsional', () => {
  assert.deepEqual(fitReceiptDimensions(4000, 3000), { width: MAX_RECEIPT_SIDE_PX, height: 960 });
  assert.deepEqual(fitReceiptDimensions(1000, 2000), { width: 640, height: MAX_RECEIPT_SIDE_PX });
  assert.deepEqual(fitReceiptDimensions(800, 600), { width: 800, height: 600 });
});
