# Finz Data Model v2

Status: diimplementasikan untuk backend dan seed. UI masih memakai dokumen kompatibilitas lama sampai milestone berikutnya.

## Prinsip

- Semua nominal integer rupiah. Tidak ada float.
- Saldo dihitung dari `openingBalance` + mutasi. Tidak ada saldo tunggal yang disimpan.
- Transfer bukan pemasukan atau pengeluaran.
- ID dokumen baru memakai ID Firestore. Seed memakai ID deterministik `${uid}_...`.
- AI menulis ke koleksi yang sama dengan input manual.
- `ai_action_log` append-only.

## Struktur Firestore

Semua koleksi berada di root. Setiap dokumen memiliki `userId`, kecuali `profiles/{uid}`.

```text
profiles/{uid}
wallets/{walletId}
categories/{categoryId}
transactions/{transactionId}
budgets/{budgetId}
goals/{goalId}
recurring_rules/{ruleId}
debts/{debtId}
ai_memory/{memoryId}
ai_action_log/{actionId}
chat_logs/{chatId}
```

Dokumen lama `users/{uid}/app/finz` dipertahankan sementara untuk UI lama. Hapus setelah migrasi UI selesai.

## Entitas

### Profile

```ts
interface Profile {
  userId: string;
  displayName: string | null;
  schemaVersion: 2;
  aiConsentAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

### Wallet

```ts
type WalletType = 'cash' | 'bank' | 'ewallet' | 'credit' | 'investment';

interface Wallet {
  id: string;
  userId: string;
  name: string;
  type: WalletType;
  openingBalance: number;
  currency: 'IDR';
  color: string;
  icon: string;
  archived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```

MVP menampilkan `cash`, `bank`, dan `ewallet`.

### Category

```ts
interface Category {
  id: string;
  userId: string;
  name: string;
  type: 'income' | 'expense';
  icon: string;
  color: string;
  isDefault: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}
```

Default Indonesia: Makan & Minum, Transportasi, Belanja, Hiburan, Tagihan, Gaji, Penghasilan lain, Lainnya.

### Transaction

```ts
type TransactionType = 'income' | 'expense' | 'transfer';
type TransactionSource = 'manual' | 'ai' | 'recurring' | 'import';
type PaymentMethod = 'QRIS' | 'Cash' | 'Transfer' | 'Debit' | 'OVO' | 'Lainnya';

interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  note: string | null;
  date: string;
  source: TransactionSource;
  description: string;
  payment: PaymentMethod;
  legacyId: number | null;
  createdAt: string;
  updatedAt: string;
}
```

Aturan:

- `income` dan `expense`: `categoryId` wajib, `toWalletId` null.
- `transfer`: `walletId` sumber, `toWalletId` tujuan, `categoryId` null, dompet berbeda.
- Tanggal masa depan tidak dihitung ke saldo tersedia.

### Budget

```ts
interface Budget {
  id: string;
  userId: string;
  categoryId: string;
  monthlyLimit: number;
  createdAt: string;
  updatedAt: string;
}
```

Satu budget per kategori. Budget tidak mengurangi saldo; hanya batas pengeluaran.

### Goal

```ts
interface Goal {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}
```

### Recurring Rule

```ts
interface RecurringRule {
  id: string;
  userId: string;
  description: string;
  type: 'income' | 'expense';
  amount: number;
  walletId: string;
  categoryId: string;
  payment: PaymentMethod;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  nextRunAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
```

Fitur eksekusi otomatis belum aktif karena tidak ada Cloud Functions. Rule disiapkan untuk fase 2.

### Debt

```ts
interface Debt {
  id: string;
  userId: string;
  direction: 'payable' | 'receivable';
  counterparty: string;
  principal: number;
  remaining: number;
  walletId: string | null;
  dueDate: string | null;
  status: 'open' | 'paid' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}
```

### AI Memory

```ts
interface AiMemory {
  id: string;
  userId: string;
  kind: 'preference' | 'summary';
  key: string;
  value: string;
  createdAt: string;
  updatedAt: string;
}
```

Hanya ringkasan dan preferensi. Bukan salinan seluruh data mentah.

### AI Action Log

```ts
interface AiActionLog {
  id: string;
  userId: string;
  entity: 'transaction' | 'wallet' | 'category' | 'budget' | 'goal' | 'recurring_rule' | 'debt';
  operation: 'create' | 'update' | 'delete' | 'transfer';
  summary: string;
  before: Array<Record<string, unknown>>;
  after: Array<Record<string, unknown>>;
  kind: 'apply' | 'undo';
  originActionId: string | null;
  createdAt: string;
  expiresAt: string;
}
```

- Create-only. Tidak boleh update atau delete.
- Undo adalah dokumen baru dengan `kind: 'undo'`.
- `expiresAt` = `createdAt + 30 hari`.
- Tombol undo harus memeriksa `expiresAt` dan apakah data target sudah berubah.

### Chat Log

```ts
interface ChatLog {
  id: string;
  userId: string;
  sender: 'user' | 'ai';
  messageText: string;
  attachedWidgetType: 'none' | 'table' | 'chart' | 'transaction_card';
  widgetPayload: Record<string, unknown> | null;
  createdAt: string;
}
```

Log bisa dihapus user. Tidak ada update.

## Index

`firestore.indexes.json` menyiapkan index untuk:

- transaksi per user dan tanggal
- transaksi per dompet dan tanggal
- transaksi per kategori dan tanggal
- budget per kategori
- goal per status
- recurring rule aktif dan jadwal
- utang per status dan jatuh tempo
- memori AI per jenis
- audit AI dan chat per waktu

## Perhitungan

```text
walletBalance = openingBalance
  + income ke wallet
  - expense dari wallet
  - transfer keluar
  + transfer masuk

totalBalance = jumlah walletBalance, hanya transaksi <= hari ini

averageDailyExpense = expense bulan ini / hari berjalan
projectedMonthlyExpense = averageDailyExpense * jumlah hari bulan ini
remainingBudget = max(0, monthlyLimit - expense kategori)
safeSpendable = max(0, saldo tersedia - total sisa budget)
```

Implementasi ada di `finz/lib/data/money.ts` dan diuji di `tests/money.test.ts`.

## Security Rules

- Semua akses harus login.
- Baca dan tulis hanya dokumen dengan `userId == request.auth.uid`.
- `profiles/{uid}` hanya untuk UID tersebut.
- Validasi tipe, enum, tanggal, integer positif, field wajib, dan aturan transfer.
- `ai_action_log`: `create` saja; `update` dan `delete` selalu false.
- `chat_logs`: create, read, delete; tanpa update.
- Query list wajib memfilter `userId`.

## Migrasi dari UI Lama

1. Baca state dari `users/{uid}/app/finz`.
2. Buat `profiles/{uid}`.
3. Buat dompet default dan kategori default.
4. Petakan transaksi lama ke dompet default dan `categoryId`.
5. Pindahkan budget, goal, chat, dan audit.
6. Verifikasi jumlah data.
7. Hapus akses dokumen lama setelah UI baru stabil.

Sampai migrasi selesai, UI lama dan koleksi baru dapat berjalan berdampingan.
