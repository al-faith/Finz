# Finz Data Model v2

Status: desain untuk migrasi. Belum diimplementasikan.

## Prinsip

- Semua nominal memakai integer rupiah. Tidak ada float.
- Saldo tidak disimpan sebagai angka tunggal yang bisa drift; saldo dihitung dari `openingBalance` + mutasi.
- Transfer bukan pemasukan atau pengeluaran. Transfer hanya memindahkan saldo antar dompet.
- ID baru memakai UUID string dari client. ID numerik lama disimpan sebagai `legacyId` selama migrasi.
- AI menulis ke model yang sama dengan input manual. AI tidak punya tabel terpisah.
- Audit log AI bersifat append-only.
- Recurring dan utang-piutang disiapkan di skema, tetapi fiturnya fase 2.

## Struktur Firestore

```text
users/{uid}
  profile
  wallets/{walletId}
  categories/{categoryId}
  transactions/{transactionId}
  budgets/{budgetId}
  goals/{goalId}
  ai_action_log/{actionId}
  chat_logs/{logId}
  recurring_rules/{ruleId}     fase 2
  debts/{debtId}               fase 2
  app/finz                     dokumen lama, hanya untuk migrasi
```

Setiap dokumen memiliki `userId` untuk validasi rules. Semua tanggal memakai ISO 8601 UTC, sedangkan tanggal transaksi memakai `YYYY-MM-DD` lokal pengguna.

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

MVP hanya menampilkan `cash`, `bank`, dan `ewallet`. `credit` dan `investment` disiapkan untuk fase berikutnya.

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

Kategori default Indonesia dibuat saat onboarding. Kategori custom sederhana cukup nama, tipe, ikon, dan warna. Kategori yang sudah dipakai transaksi tidak boleh dihapus permanen; gunakan `archived`.

### Transaction

```ts
type TransactionKind = 'income' | 'expense' | 'transfer';

interface Transaction {
  id: string;
  userId: string;
  kind: TransactionKind;
  occurredAt: string;
  description: string;
  amount: number;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  payment: 'QRIS' | 'Cash' | 'Transfer' | 'Debit' | 'OVO' | 'Lainnya';
  note: string | null;
  source: 'manual' | 'ai' | 'recurring' | 'import';
  legacyId: number | null;
  createdAt: string;
  updatedAt: string;
}
```

Aturan:

- `income`: `toWalletId = null`, `categoryId` wajib.
- `expense`: `toWalletId = null`, `categoryId` wajib.
- `transfer`: `walletId` sumber, `toWalletId` tujuan, `categoryId = null`, `amount > 0`, `walletId != toWalletId`.
- Transfer tidak masuk laporan pemasukan/pengeluaran, hanya mutasi saldo.
- Transaksi bertanggal masa depan tidak dihitung ke saldo tersedia.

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

Satu budget per kategori. Budget lama dari `CategoryRecord.monthlyBudgetLimit` dimigrasikan ke sini. Untuk periode per bulan yang berbeda, tambahkan `period` nanti tanpa mengubah transaksi.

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

Kontribusi goal belum menjadi transaksi pada MVP. Fase berikutnya bisa menambahkan `goal_contributions` agar riwayat setoran tidak hilang.

### AI Action Log

```ts
interface AiActionLog {
  id: string;
  userId: string;
  entity: 'transaction' | 'wallet' | 'category' | 'budget' | 'goal';
  operation: 'create' | 'update' | 'delete' | 'transfer';
  summary: string;
  before: unknown[];
  after: unknown[];
  createdAt: string;
  expiresAt: string;
  kind: 'apply' | 'undo';
  originActionId: string | null;
}
```

Aturan:

- Dokumen hanya boleh dibuat. Tidak boleh `update` atau `delete`.
- Undo tidak mengubah dokumen lama. Undo membuat dokumen baru dengan `kind = 'undo'` dan `originActionId`.
- Tombol Urungkan hanya muncul jika `expiresAt > now` dan data target belum berubah.
- Status efektif dihitung dari ada/tidaknya entri undo terbaru.
- `expiresAt` = `createdAt + 30 hari`.
- Untuk beta, pembersihan dokumen lama bisa memakai TTL Firestore atau dibiarkan; kebijakan final ditentukan sebelum publik.

### Chat Log

```ts
interface ChatLog {
  id: string;
  userId: string;
  sender: 'user' | 'ai';
  messageText: string;
  attachedWidgetType: 'none' | 'table' | 'chart' | 'transaction_card';
  widgetPayload: unknown | null;
  createdAt: string;
}
```

Riwayat chat dipisah dari transaksi agar dokumen transaksi tetap kecil.

### Recurring Rule — fase 2

```ts
interface RecurringRule {
  id: string;
  userId: string;
  description: string;
  kind: 'income' | 'expense';
  amount: number;
  walletId: string;
  categoryId: string;
  payment: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  nextRunAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
```

### Debt — fase 2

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

## Index yang dibutuhkan

- `transactions`: `userId + occurredAt desc`
- `transactions`: `userId + walletId + occurredAt desc`
- `transactions`: `userId + categoryId + occurredAt desc`
- `budgets`: `userId + categoryId`
- `goals`: `userId + status`
- `ai_action_log`: `userId + createdAt desc`
- `chat_logs`: `userId + createdAt desc`

## Aturan Firestore

```text
match /users/{uid}/{document=**} {
  allow read: if request.auth != null && request.auth.uid == uid;
}

match /users/{uid}/ai_action_log/{actionId} {
  allow read: if request.auth != null && request.auth.uid == uid;
  allow create: if request.auth != null
    && request.auth.uid == uid
    && request.resource.data.userId == uid
    && request.resource.data.kind in ['apply', 'undo'];
  allow update, delete: if false;
}
```

Dokumen lama `app/finz` boleh dibaca dan dihapus saat migrasi, lalu aksesnya ditutup setelah semua pengguna dimigrasikan.

## Perhitungan

```text
walletBalance = openingBalance
  + sum(income ke wallet)
  - sum(expense dari wallet)
  - sum(transfer keluar)
  + sum(transfer masuk)

totalBalance = sum(walletBalance, hanya transaksi <= hari ini)

averageDailyExpense = expense periode / hari yang sudah berjalan
projectedMonthlyExpense = averageDailyExpense * jumlah hari bulan itu
```

Aturan tambahan:

- Transfer tidak masuk `income`, `expense`, atau `savingsRate`.
- Tanggal masa depan tidak masuk saldo tersedia.
- Hari yang dipakai untuk rata-rata adalah hari berjalan, bukan total hari satu bulan.
- `safeSpendableAmount` minimal memperhitungkan saldo tersedia dan sisa anggaran; formula final perlu test kasus.
- AI context mengirim dompet, saldo tiap dompet, kategori, budget, goal, dan transaksi terbaru.

## Migrasi dari state v1

1. Baca `finz.storage.v1` atau dokumen `users/{uid}/app/finz`.
2. Buat `profile` dengan `schemaVersion: 2`.
3. Buat dompet default `Dompet utama` tipe `cash`, `openingBalance: 0`.
4. Pindahkan transaksi lama ke dompet default; `legacyId` diisi ID numerik lama.
5. Petakan nama kategori lama ke `categoryId` default.
6. Pindahkan `monthlyBudgetLimit` ke `budgets`.
7. Pindahkan goal apa adanya.
8. Pindahkan `aiActionLog` lama ke `ai_action_log` sebagai `kind: 'apply'`; entri berstatus `undone` dibuatkan entri `kind: 'undo'`.
9. Pindahkan `chatLogs` ke `chat_logs`.
10. Tulis `schemaVersion: 2` hanya setelah semua batch berhasil.
11. Jangan hapus dokumen lama sampai migrasi diverifikasi.
12. Sediakan export/backup sebelum migrasi dijalankan.

## Urutan implementasi

1. Tambah tipe v2 + unit test validasi dan kalkulasi saldo.
2. Tambah repository Firestore per koleksi dan adapter lokal v2.
3. Tambah migrasi v1 -> v2 dengan backup dan idempotensi.
4. Tambah UI dompet dan transfer.
5. Tambah UI kategori custom dan budget.
6. Tambah UI goal.
7. Ganti AI context + tool agar memakai dompet/kategori v2.
8. Pisahkan `ai_action_log` dan terapkan create-only rules.
9. Tambah undo 30 hari tanpa update dokumen audit.
10. Hapus akses dokumen monolitik setelah migrasi aman.
