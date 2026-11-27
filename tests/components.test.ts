import test from "node:test";
import assert from "node:assert/strict";

import { renderChatPage } from "../finz/components/chat-page.ts";
import {
  escapeHtml,
  formatRupiah,
  renderTransactionConfirmCard,
} from "../finz/components/transaction-confirm-card.ts";
import { parseTransactions } from "../finz/lib/transaction-parser.ts";
import type { ParsedTransaction } from "../finz/lib/transaction-parser.ts";

test("halaman chat memiliki composer, percakapan, dan quick prompt", () => {
  const html = renderChatPage();

  assert.match(html, /id="chatForm"/);
  assert.match(html, /id="conversation"/);
  assert.match(html, /id="chatInput"/);
  assert.match(html, /data-prompt="Cek saldo aku"/);
});

test("halaman chat meng-escape nama pengguna", () => {
  const html = renderChatPage({ userName: "<b>Fenty</b>" });

  assert.ok(!html.includes("<b>Fenty</b>"));
  assert.match(html, /&lt;b&gt;Fenty&lt;\/b&gt;/);
});

test("kartu konfirmasi menampilkan transaksi dan nominal", () => {
  const transactions = parseTransactions("beli kopi 25rb qris, dapat gaji 5jt", {
    date: "2026-11-26",
  });
  const html = renderTransactionConfirmCard(transactions, { currency: (value) => String(value) });

  assert.match(html, /2 transaksi siap dicatat/);
  assert.match(html, /\+5000000/);
  assert.match(html, /25000/);
  assert.match(html, /data-action="confirm"/);
  assert.match(html, /data-action="cancel"/);
});

test("kartu konfirmasi kosong menonaktifkan tombol konfirmasi", () => {
  const html = renderTransactionConfirmCard([]);

  assert.match(html, /Belum ada transaksi untuk dikonfirmasi/);
  assert.match(html, /data-action="confirm" disabled/);
});

test("deskripsi transaksi di-escape saat dirender", () => {
  const transaction: ParsedTransaction = {
    id: 1,
    occurredAt: "2026-11-26",
    description: "<script>alert(1)</script>",
    category: "Lainnya",
    payment: "Lainnya",
    type: "expense",
    amount: 1000,
    icon: "●",
  };

  const html = renderTransactionConfirmCard([transaction]);

  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(escapeHtml("a & b"), "a &amp; b");
});

test("formatRupiah memakai pemisah ribuan Indonesia", () => {
  assert.match(formatRupiah(25000), /25\.000/);
});
