import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CSV_HEADER,
  escapeCsvCell,
  toCsv,
  transactionCsv,
  transactionCsvRows,
} from '../src/domain/export.ts';

test('escapeCsvCell mengosongkan nilai kosong dan mengutip sel khusus', () => {
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(undefined), '');
  assert.equal(escapeCsvCell(''), '');
  assert.equal(escapeCsvCell('Makan siang'), 'Makan siang');
  assert.equal(escapeCsvCell('Makan, minum'), '"Makan, minum"');
  assert.equal(escapeCsvCell('Dia bilang "halo"'), '"Dia bilang ""halo"""');
  assert.equal(escapeCsvCell('baris satu\nbaris dua'), '"baris satu\nbaris dua"');
});

test('escapeCsvCell mencegah injeksi rumus', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+628123456789'), "'+628123456789");
  assert.equal(escapeCsvCell('-500'), "'-500");
  assert.equal(escapeCsvCell('@user'), "'@user");
});

test('toCsv memakai header tetap dan menggabungkan baris', () => {
  assert.equal(
    toCsv([CSV_HEADER]),
    'tanggal,jenis,jumlah,dompet,ke dompet,kategori,deskripsi,catatan',
  );
  assert.equal(
    toCsv([['2026-12-07', 'Pemasukan', '100000', 'Bank', '', 'Gaji', 'Gaji Desember', '']]),
    '2026-12-07,Pemasukan,100000,Bank,,Gaji,Gaji Desember,',
  );
});

test('transactionCsvRows memetakan nama dompet dan kategori', () => {
  const rows = transactionCsvRows(
    [
      {
        type: 'transfer',
        amount: 250_000,
        walletId: 'bank',
        toWalletId: 'savings',
        categoryId: null,
        date: '2026-12-07',
        description: 'Setor tabungan',
        note: 'rutin',
      },
      {
        type: 'expense',
        amount: 50_000,
        walletId: 'cash',
        toWalletId: null,
        categoryId: 'food',
        date: '2026-12-07',
        description: 'Makan, minum',
        note: null,
      },
    ],
    [
      { id: 'bank', name: 'Bank' },
      { id: 'savings', name: 'Tabungan' },
      { id: 'cash', name: 'Tunai' },
    ],
    [{ id: 'food', name: 'Makan' }],
  );

  assert.deepEqual(rows[0], ['2026-12-07', 'Transfer', '250000', 'Bank', 'Tabungan', '', 'Setor tabungan', 'rutin']);
  assert.deepEqual(rows[1], ['2026-12-07', 'Pengeluaran', '50000', 'Tunai', '', 'Makan', 'Makan, minum', '']);
});

test('transactionCsv aman untuk nilai kosong dan deskripsi kosong', () => {
  const csv = transactionCsv(
    [
      {
        type: 'income',
        amount: 0,
        walletId: 'missing',
        toWalletId: null,
        categoryId: null,
        date: '2026-12-07',
        description: '',
        note: null,
      },
    ],
    [],
    [],
  );
  assert.equal(csv.split('\r\n')[0], CSV_HEADER.join(','));
  assert.equal(csv.split('\r\n')[1], '2026-12-07,Pemasukan,0,,,,,');
});
