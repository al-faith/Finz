# Finz Data Model v2

Status: kontrak data v2. Security Rules v2 sudah diterapkan di `firestore.rules` dan diuji di `tests/firestore.rules.test.ts`. `finz/lib/data/*`, seed, dan scripts masih memakai model lama sampai D2b. Tidak ada migrasi data.

## Prinsip

- Semua nominal uang adalah integer rupiah. Tidak ada float.
- Semua data user berada di bawah `users/{uid}/...`. Profil adalah dokumen `users/{uid}`.
- Kepemilikan ditentukan oleh path (`request.auth.uid == uid`). Dokumen tidak menyimpan field `userId`.
- Saldo dompet disimpan di dokumen dompet (`balance`) dan diubah dengan `increment()` dalam satu batch bersama transaksinya. Saldo boleh negatif. Ada tombol "Hitung ulang saldo" untuk rekonsiliasi.
- Transfer bukan pemasukan atau pengeluaran.
- Hapus = soft delete. Hapus permanen hanya boleh untuk dokumen yang sudah ditandai terhapus, kecuali `ai_memory` dan `chat_logs`.
- AI menulis ke koleksi yang sama dengan input manual.
- `ai_action_log` bersifat create-only.

## Struktur Firestore

```text
users/{uid}                              # profil
users/{uid}/wallets/{walletId}
users/{uid}/categories/{categoryId}
users/{uid}/transactions/{transactionId}
users/{uid}/budgets/{budgetId}
users/{uid}/goals/{goalId}
users/{uid}/recurring_rules/{ruleId}
users/{uid}/debts/{debtId}
users/{uid}/ai_memory/{memoryId}
users/{uid}/ai_action_log/{actionId}
users/{uid}/chat_logs/{chatId}
```

ID dokumen baru memakai ID Firestore. Seed memakai ID deterministik.

## Siklus Hidup Dokumen (Soft Delete)

Berlaku untuk `wallets`, `categories`, `transactions`, `budgets`, `goals`, `recurring_rules`, dan `debts`.

Setiap dokumen memiliki:

```ts
interface Lifecycle {
  deletedAt: string | null; // ISO 8601; null = aktif
  version: number;          // int >= 1; mulai 1
}
```

Aturan:

- Create: `deletedAt == null` dan `version == 1`. Kedua field wajib ada.
- Update biasa: `deletedAt` tetap `null`, `version == resource.version + 1`.
- Soft delete: `deletedAt` diisi timestamp, `version == resource.version + 1`. Hanya `deletedAt`, `version`, dan `updatedAt` yang boleh berubah.
- Restore: `deletedAt` kembali `null`, `version == resource.version + 1`. Hanya `deletedAt`, `version`, dan `updatedAt` yang boleh berubah.
- Dokumen terhapus tidak boleh diubah field lain. Perubahan selain restore ditolak.
- Hard delete hanya boleh jika `resource.deletedAt != null`.
- Semua query daftar di client wajib memakai filter `deletedAt == null`. Rules tidak memaksa filter ini pada read agar dokumen terhapus tetap bisa di-restore atau dihapus permanen.

Catatan `version` dan `increment()`: rules melihat hasil transform server, jadi `version: increment(1)` memenuhi `version == resource.version + 1`. Dua penulis yang sama-sama memakai `increment(1)` dari salinan basi yang sama sama-sama diterima; `version` naik dua kali. Artinya `version` bukan pengunci optimistik untuk tulisan berbasis `increment()`. Untuk perubahan baca-ubah-tulis, gunakan transaksi Firestore.

`ai_memory` dan `chat_logs` tidak memakai soft delete. Pemilik boleh hard delete langsung. `chat_logs` tidak boleh di-update.

## Entitas

### Profile

```ts
interface Profile {
  displayName: string | null;   // maks 80 karakter
  schemaVersion: 2;
  aiConsentAt: string | null;   // ISO 8601
  createdAt: string;            // ISO 8601
  updatedAt: string;            // ISO 8601
}
```

Profil tidak memakai `deletedAt`/`version`. Pemilik boleh membuat, membaca, mengubah, dan menghapus dokumen profil (dipakai alur hapus akun).

### Wallet

```ts
type WalletType = 'cash' | 'bank' | 'ewallet' | 'credit' | 'investment' | 'savings';

interface Wallet extends Lifecycle {
  name: string;                 // 1..80 karakter
  type: WalletType;
  balance: number;              // int, boleh negatif
  currency: 'IDR';
  color: string;
  icon: string;
  archived: boolean;
  sortOrder: number;            // int
  goalId: string | null;        // wajib untuk type 'savings'; null/absen untuk type lain
  createdAt: string;
  updatedAt: string;
}
```

`type: 'savings'` adalah "kantong tabungan" milik satu goal. Saldo kantong tidak dihitung di "Saldo tersedia". Untuk type selain `savings`, `goalId` harus `null` atau tidak ada.

### Category

```ts
interface Category extends Lifecycle {
  name: string;                 // 1..80 karakter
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

interface Transaction extends Lifecycle {
  type: TransactionType;
  amount: number;               // int > 0
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  note: string | null;
  date: string;                 // YYYY-MM-DD
  source: TransactionSource;
  description: string;          // 1..280 karakter
  payment: PaymentMethod;
  createdAt: string;
  updatedAt: string;
}
```

Aturan:

- `income` dan `expense`: `categoryId` wajib, `toWalletId` `null`.
- `transfer`: `walletId` sumber, `toWalletId` tujuan wajib, `categoryId` `null`, sumber != tujuan, `amount > 0`.
- Tidak ada field `legacyId`.
- Tanggal masa depan tidak dihitung ke saldo tersedia.

### Budget

```ts
interface Budget extends Lifecycle {
  categoryId: string;
  monthlyLimit: number;         // int > 0
  createdAt: string;
  updatedAt: string;
}
```

Satu budget per kategori. Budget tidak mengurangi saldo; hanya batas pengeluaran.

### Goal

```ts
interface Goal extends Lifecycle {
  title: string;                // 1..80 karakter
  targetAmount: number;         // int > 0
  deadline: string | null;      // YYYY-MM-DD
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}
```

Goal tidak menyimpan `currentAmount`. Nilai "terkumpul" adalah `balance` dompet `savings` yang menunjuk ke goal ini (`wallets.goalId == goalId`).

### Recurring Rule

```ts
interface RecurringRule extends Lifecycle {
  description: string;          // 1..280 karakter
  type: 'income' | 'expense';
  amount: number;               // int > 0
  walletId: string;
  categoryId: string;
  payment: PaymentMethod;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;             // int > 0
  nextRunAt: string;            // YYYY-MM-DD
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
```

Eksekusi otomatis belum aktif karena tidak ada Cloud Functions. Skema disiapkan untuk fase 2.

### Debt

```ts
interface Debt extends Lifecycle {
  direction: 'payable' | 'receivable';
  counterparty: string;         // 1..80 karakter
  principal: number;            // int > 0
  remaining: number;            // int >= 0 dan <= principal
  walletId: string | null;
  dueDate: string | null;       // YYYY-MM-DD
  status: 'open' | 'paid' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}
```

### AI Memory

```ts
interface AiMemory {
  kind: 'preference' | 'summary';
  key: string;                  // 1..128 karakter
  value: string;                // maks 4000 karakter
  createdAt: string;
  updatedAt: string;
}
```

Hanya ringkasan dan preferensi, bukan salinan seluruh data mentah. Pemilik boleh create, read, update, dan hard delete.

### AI Action Log

```ts
interface AiActionLog {
  entity: 'transaction' | 'wallet' | 'category' | 'budget' | 'goal' | 'recurring_rule' | 'debt';
  operation: 'create' | 'update' | 'delete' | 'transfer';
  summary: string;              // 1..500 karakter
  before: Array<Record<string, unknown>>;
  after: Array<Record<string, unknown>>;
  kind: 'apply' | 'undo';
  originActionId: string | null;
  createdAt: string;            // ISO 8601
  expiresAt: Timestamp;         // Firestore Timestamp, createdAt + 30 hari
}
```

- Create-only. Update selalu ditolak.
- Delete hanya boleh jika `request.time` sudah melewati `expiresAt`. Karena itu `expiresAt` disimpan sebagai Firestore `Timestamp`, bukan string, agar bisa dibandingkan langsung dengan `request.time`.
- Undo adalah dokumen baru dengan `kind: 'undo'`. Dokumen log lama tidak pernah diubah.
- `before` dan `after` adalah list, bukan map.

### Chat Log

```ts
interface ChatLog {
  sender: 'user' | 'ai';
  messageText: string;          // 1..8000 karakter
  attachedWidgetType: 'none' | 'table' | 'chart' | 'transaction_card';
  widgetPayload: Record<string, unknown> | null;
  createdAt: string;
}
```

Pemilik boleh create, read, dan hard delete. Update selalu ditolak.

## Index

`firestore.indexes.json` memakai nama `collectionGroup` subkoleksi tanpa prefix `userId`:

- `transactions` per tanggal
- `transactions` per dompet dan tanggal
- `transactions` per kategori dan tanggal
- `budgets` per kategori
- `goals` per status
- `recurring_rules` aktif dan jadwal
- `debts` per status dan jatuh tempo
- `ai_memory` per jenis
- `ai_action_log` per waktu
- `chat_logs` per waktu

Query berjalan di dalam subkoleksi satu user (`users/{uid}/...`), jadi tidak perlu field `userId` di index maupun filter query.

## Perhitungan

```text
saldo tersedia = jumlah balance dompet dengan type != 'savings'
di tabungan   = jumlah balance dompet dengan type == 'savings'
terkumpul goal = balance dompet savings yang goalId == goal.id

perubahan balance wallet = income + transfer masuk - expense - transfer keluar
```

Perubahan saldo dilakukan dengan `increment()` dalam batch/transaksi yang sama dengan dokumen transaksi. "Hitung ulang saldo" menghitung ulang dari riwayat transaksi untuk rekonsiliasi.

Perhitungan budget dan proyeksi:

```text
remainingBudget = max(0, monthlyLimit - expense kategori)
averageDailyExpense = expense bulan ini / hari berjalan
projectedMonthlyExpense = averageDailyExpense * jumlah hari bulan ini
safeSpendable = max(0, saldo tersedia - total sisa budget)
```

## Security Rules

- Semua akses harus login. Kepemilikan ditentukan path: `owns(uid)`.
- Create memvalidasi `hasOnly` (menolak field ekstra), tipe, enum, panjang, dan nilai.
- Dokumen soft-delete memakai siklus create/update/soft delete/restore/hard delete di atas.
- `ai_memory`: create, read, update, delete oleh pemilik.
- `chat_logs`: create, read, delete oleh pemilik; update selalu ditolak.
- `ai_action_log`: create dan read oleh pemilik; update selalu ditolak; delete hanya setelah `expiresAt`.
- `users/{uid}` (profil): read, create, update, delete oleh pemilik.

## Batasan Tanpa Backend Tepercaya

Rules tidak bisa menjamin hal-hal berikut:

- Integritas saldo: client bisa mengubah `balance` tanpa transaksi yang cocok, atau membuat transaksi tanpa mengubah saldo. Batch atomik hanya menjamin keduanya berhasil/gagal bersama, bukan bahwa nilainya benar.
- Integritas referensi: `walletId`, `toWalletId`, `categoryId`, dan `goalId` tidak diperiksa keberadaan atau kepemilikannya oleh rules. Client bisa menulis ID yang tidak ada.
- Urutan/keunikan: rules tidak mencegah dua budget untuk kategori yang sama, dua dompet savings untuk goal yang sama, atau ID duplikat secara logis.
- Waktu server: `createdAt`/`updatedAt`/`deletedAt` adalah string dari client dan bisa dipalsukan. Hanya `expiresAt` pada `ai_action_log` yang dibandingkan dengan `request.time`.
- Keaslian log AI: `ai_action_log` dibuat dari client, jadi isinya bisa dipalsukan atau tidak lengkap. Rules hanya menjamin create-only dan masa simpan.
- Filter daftar: client wajib menambahkan `deletedAt == null`. Rules tidak memaksa filter itu.
- Operasi lintas dokumen: "Hapus semua data" tidak atomik. Client harus menghapus/menandai dokumen satu per satu; kegagalan di tengah jalan meninggalkan data sebagian.

Akibatnya, tanpa backend tepercaya, kebenaran saldo dan konsistensi lintas dokumen bergantung pada kode client yang jujur. "Hitung ulang saldo" adalah jalur pemulihan, bukan jaminan.
