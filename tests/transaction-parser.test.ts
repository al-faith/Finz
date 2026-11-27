import test from "node:test";
import assert from "node:assert/strict";

import { parseAmount, parseTransactions } from "../finz/lib/transaction-parser.ts";

test("parseAmount memahami satuan rupiah populer", () => {
  assert.equal(parseAmount("25rb"), 25000);
  assert.equal(parseAmount("5jt"), 5000000);
  assert.equal(parseAmount("Rp 1.500.000"), 1500000);
  assert.equal(parseAmount("1,5jt"), 1500000);
  assert.equal(parseAmount("100k"), 100000);
  assert.equal(parseAmount("tanpa angka"), null);
});

test("parseTransactions mengekstrak beberapa transaksi dari satu kalimat", () => {
  const result = parseTransactions("Tadi beli kopi 25rb pakai QRIS, terus dapat gaji 5jt", {
    date: "2026-11-26",
  });

  assert.equal(result.length, 2);

  const [kopi, gaji] = result;
  assert.equal(kopi.amount, 25000);
  assert.equal(kopi.category, "Makan & Minum");
  assert.equal(kopi.payment, "QRIS");
  assert.equal(kopi.type, "expense");
  assert.equal(kopi.description, "Kopi");
  assert.equal(kopi.occurredAt, "2026-11-26");

  assert.equal(gaji.amount, 5000000);
  assert.equal(gaji.category, "Gaji");
  assert.equal(gaji.type, "income");
  assert.equal(gaji.description, "Gaji");
});

test("parseTransactions mengenali metode pembayaran dan kategori", () => {
  const [result] = parseTransactions("Makan siang 48ribu cash", { date: "2026-11-25" });

  assert.ok(result);
  assert.equal(result.amount, 48000);
  assert.equal(result.category, "Makan & Minum");
  assert.equal(result.payment, "Cash");
});

test("parseTransactions mengabaikan teks tanpa transaksi", () => {
  assert.deepEqual(parseTransactions("Halo apa kabar"), []);
  assert.deepEqual(parseTransactions("Tahun 2026"), []);
});

test("parseTransactions memakai startId berurutan", () => {
  const result = parseTransactions("beli kopi 10rb dan bayar listrik 100rb", {
    date: "2026-11-26",
    startId: 40,
  });

  assert.deepEqual(
    result.map((transaction) => transaction.id),
    [40, 41],
  );
});
