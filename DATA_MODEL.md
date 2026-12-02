# Finz Data Model v2

Status: kontrak data v2. Security Rules v2 sudah diterapkan di `firestore.rules` dan diuji di `tests/firestore.rules.test.ts`. Model dan helper path ada di `src/data/v2/models.ts`; seed dan scripts sudah memakai path serta model v2. Tidak ada migrasi data.

## Prinsip

- Semua nominal uang adalah integer rupiah. Tidak ada float.
- Semua data user berada di bawah `users/{uid}/...`. Profil adalah dokumen `users/{uid}`.
- Kepemilikan ditentukan oleh path (`request.auth.uid == uid`). Dokumen tidak menyimpan field `userId`.
- Saldo dompet disimpan di dokumen dompet (`balance`) dan diubah dengan `increment()` dalam satu batch bersama transaksinya. Saldo boleh negatif. Ada tombol "Hitung ulang saldo" untuk rekonsiliasi.
- Transfer bukan pemasukan atau pengeluaran.
- Hapus = soft delete. Hapus permanen hanya boleh untuk dokumen yang sudah ditandai terhapus, kecuali `ai_memory`, `chat_logs`, dan `ai_action_log` (dengan syarat di bawah).
- AI menulis ke koleksi yang sama dengan input manual.
- `ai_action_log` create-only; delete hanya setelah `expiresAt` atau saat penanda hapus akun aktif.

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

ID dokumen baru memakai ID Firestore. Seed memakai ID deterministik. Helper path di `src/data/v2/models.ts`: `profilePath`, `walletPath`, `categoryPath`, `transactionPath`, `budgetPath`, `goalPath`, `recurringRulePath`, `debtPath`, `aiMemoryPath`, `aiActionLogPath`, `chatLogPath`.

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
- `createdAt` tidak boleh berubah pada update mana pun (profil, wallets, categories, transactions, budgets, goals, recurring_rules, debts, ai_memory). Untuk wallet, `type` dan `goalId` juga tidak boleh berubah saat update.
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
  deletionRequestedAt: string | null; // ISO 8601; penanda hapus semua data
  createdAt: string;            // ISO 8601
  updatedAt: string;            // ISO 8601
}
```

Profil tidak memakai `deletedAt`/`version`. Pemilik boleh membuat, membaca, mengubah, dan menghapus dokumen profil (dipakai alur hapus akun). `createdAt` tidak boleh berubah saat update.

`deletionRequestedAt` adalah penanda hapus semua data. Selama field ini terisi (bukan `null`), `ai_action_log` boleh dihapus sebelum `expiresAt` dan aplikasi melanjutkan penghapusan tanpa bootstrap. Jika dokumen profil sudah tidak ada, rules menolak delete `ai_action_log` yang belum kedaluwarsa; karena itu penanda harus diisi sebelum profil dihapus.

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

Default Indonesia: Makan & Minum, Transportasi, Belanja, Hiburan, Tagihan, Gaji, Penghasilan lain, Lainnya, dan Saldo awal. Kategori `Saldo awal` memakai ID tetap `saldo-awal`, bertipe `income`, dan disembunyikan dari pilihan kategori biasa.

### Transaction

```ts
type TransactionType = 'income' | 'expense' | 'transfer';
type TransactionSource = 'manual' | 'ai' | 'recurring' | 'import';

interface Transaction extends Lifecycle {
  type: TransactionType;
  amount: number;               // int > 0
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  note: string | null;          // maks 500 karakter
  date: string;                 // YYYY-MM-DD
  source: TransactionSource;
  description: string;          // 1..280 karakter
  payment: string | null;       // opsional, string bebas maks 40 karakter
  createdAt: string;
  updatedAt: string;
}
```

Aturan:

- `payment` tidak memakai enum. Nilai bebas (mis. `QRIS`, `Cash`, `Transfer`, `Debit`, `OVO`, `Lainnya`, atau nama lain) selama string dan maks 40 karakter. Boleh `null`/tidak ada.
- `note` maks 500 karakter.
- `income` dan `expense`: `categoryId` wajib, `toWalletId` `null`.
- `transfer`: `walletId` sumber, `toWalletId` tujuan wajib, `categoryId` `null`, sumber != tujuan, `amount > 0`.
- Tidak ada field `legacyId`.
- Semua transaksi yang belum dihapus dihitung ke saldo, tanpa memandang tanggal. MVP tidak punya konsep transaksi masa depan.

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

Goal tidak bisa dihapus, dibatalkan, atau diselesaikan selama masih ada dompet `savings` aktif dengan `goalId` tersebut dan `balance != 0`. Dompet `savings` juga tidak boleh di-soft-delete saat `balance != 0`. Untuk mengosongkan kantong: transfer ke dompet lain ("Tarik ke dompet") atau catat expense langsung dari dompet `savings` ("Pakai untuk belanja"). Expense dari dompet `savings` DIIZINKAN. Karena rules tidak bisa menegakkan aturan saldo ini, semua jalur wajib memakai fungsi murni `canCloseGoal(goal, wallets)` dan `canArchiveSavingsWallet(wallet)`.

### Saldo Awal

"Saldo awal" BUKAN pendapatan. Saldo awal dicatat sebagai transaksi `income` dengan `categoryId = 'saldo-awal'`, kategori default bawaan dengan ID tetap yang disembunyikan dari pilihan kategori. Transaksi ini tetap dihitung ke saldo dompet, tetapi dikecualikan dari "Pemasukan bulan ini", arus kas, rasio tabungan, rata-rata pengeluaran, dan proyeksi bulanan. Model v2 tidak punya field `openingBalance`; data lama hanya data uji dan tidak dimigrasikan.

### Recurring Rule

```ts
interface RecurringRule extends Lifecycle {
  description: string;          // 1..280 karakter
  type: 'income' | 'expense';
  amount: number;               // int > 0
  walletId: string;
  categoryId: string;
  payment: string | null;       // opsional, string bebas maks 40 karakter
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
- Delete diizinkan jika `request.time` sudah melewati `expiresAt`, ATAU profil `users/{uid}` punya `deletionRequestedAt != null`. Rules memakai `get()` pada profil; jika profil tidak ada, delete ditolak (bukan dianggap boleh). Karena itu penanda hapus akun harus diisi sebelum profil dihapus.
- Karena `expiresAt` dibandingkan langsung dengan `request.time`, field ini disimpan sebagai Firestore `Timestamp`, bukan string.
- Undo adalah dokumen baru dengan `kind: 'undo'`. Dokumen log lama tidak pernah diubah.
- `before` dan `after` adalah list, bukan map.
- Setiap delete memanggil `get()` profil. Tes emulator: batch hapus 10, 20, dan 30 log dengan penanda terisi semuanya diterima (get() pada dokumen profil yang sama tampaknya di-cache). Batas resmi Firestore tetap 20 akses dokumen per batched write; jika ragu di produksi, pecah batch menjadi <=20.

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

## Hapus Semua Data

Urutan yang disepakati (lihat `CLAUDE.md`):

1. Set `users/{uid}.deletionRequestedAt` ke timestamp.
2. Hapus dokumen data: soft delete lalu hard delete untuk `wallets`, `categories`, `transactions`, `budgets`, `goals`, `recurring_rules`, dan `debts`.
3. Hapus `ai_memory` dan `chat_logs` (hard delete).
4. Hapus `ai_action_log` (boleh sebelum `expiresAt` karena penanda terisi).
5. Hapus dokumen profil `users/{uid}`.
6. Hapus akun login.

Penghapusan `ai_action_log` dilakukan per batch maksimal 10 dokumen (batas resmi 20 akses rules per batched write; emulator lebih longgar dan tidak bisa dijadikan patokan).

Selama penanda terisi, `ai_action_log` boleh dihapus sebelum kedaluwarsa dan aplikasi melanjutkan penghapusan tanpa bootstrap. Jangan menghapus profil sebelum `ai_action_log`: setelah profil hilang, delete log yang belum kedaluwarsa ditolak rules.

## Index

`firestore.indexes.json` hanya berisi indeks komposit yang benar-benar dipakai query terdaftar:

- `transactions(deletedAt ASC, date DESC)` untuk `transactionsByMonth`, `listTransactions`, dan `listMonthTransactions` (kesetaraan `deletedAt` + rentang/urut `date`).

Query lain memakai indeks satu-field otomatis. `wallets(deletedAt, goalId)` tidak perlu dideklarasikan karena kedua filternya kesetaraan; dokumentasi Firestore menyatakan query dengan beberapa filter kesetaraan dilayani penggabungan indeks otomatis ("Cloud Firestore can merge the indexes for simple equality filters"). Indeks berikut sengaja BELUM ditambahkan dan baru boleh ditambahkan saat query-nya benar-benar dibuat, beserta pembaruan `store-queries.ts` dan tes penjaganya:

- `transactions(walletId, date)`
- `transactions(categoryId, date)`
- `recurring_rules(active, nextRunAt)`
- `debts(status, dueDate)`

Emulator Firestore TIDAK memvalidasi `firestore.indexes.json`, jadi `tests/store-queries.test.ts` adalah penjaga sebelum deploy: menolak indeks kurang dari dua field, indeks duplikat, dan indeks yang tidak dipakai query terdaftar. Query berjalan di dalam subkoleksi satu user (`users/{uid}/...`), jadi tidak perlu field `userId` di indeks maupun filter query.

## Perhitungan

```text
saldo dompet (tersimpan) = jumlah delta SEMUA transaksi yang belum dihapus, tanpa memandang tanggal
saldo tersedia = jumlah balance dompet type != 'savings' yang tidak terhapus dan tidak arsip
di tabungan   = jumlah balance dompet type == 'savings' yang tidak terhapus
terkumpul goal = jumlah balance dompet savings yang tidak terhapus dengan goalId == goal.id

delta transaksi:
  income   = +amount ke walletId
  expense  = -amount dari walletId
  transfer = -amount dari walletId, +amount ke toWalletId
  deletedAt != null = 0

edit   = balik delta lama lalu terapkan delta baru
hapus  = balik delta transaksi
restore = terapkan lagi delta transaksi
recomputeBalance(wallet, transaksi) = mulai dari 0, jumlahkan delta semua transaksi aktif
```

Tidak ada konsep transaksi masa depan di MVP: transaksi bertanggal masa depan tetap dihitung ke saldo. Saldo tersimpan di dokumen dompet dan tombol "Hitung ulang saldo" memakai aturan yang sama; rekonsiliasi mulai dari nol dan tidak memakai saldo awal tersembunyi. Model v2 tidak punya field `openingBalance`; saldo awal dicatat sebagai transaksi `income` berkategori `saldo-awal`.

Perubahan saldo dilakukan dengan `increment()` dalam batch/transaksi yang sama dengan dokumen transaksi. "Hitung ulang saldo" menghitung ulang dari riwayat transaksi untuk rekonsiliasi.

### Total bulanan

Keputusan D3a: total bulanan memakai opsi (a), yaitu membaca semua transaksi bulan berjalan lewat SATU snapshot bersama yang dipakai semua layar, bukan query total per layar.

`listMonthTransactions(uid, 'YYYY-MM')` mengembalikan `{ items, truncated }` dari query `deletedAt == null` + rentang `date`, urut `date DESC`, `limit(1001)`. Hasil dibatasi 1000 dokumen; `truncated = true` bila ada dokumen ke-1001. Query ini memakai indeks komposit `transactions(deletedAt, date DESC)` yang sudah ada; tidak ada indeks baru.

`periodSummary(items, truncated)` mengembalikan pemasukan, pengeluaran, arus kas, rata-rata harian, dan `complete: boolean` (`false` bila truncated). Transaksi berkategori `saldo-awal` tetap dikecualikan dari ringkasan, tetapi tetap dipakai untuk saldo dompet.

Jika `truncated = true`, UI WAJIB menampilkan penanda "belum lengkap" pada ringkasan bulanan; dilarang menampilkan total seolah-olah lengkap. Daftar Transaksi memakai paginasi 50 per halaman dengan cursor, terpisah dari snapshot ringkasan. Opsi (c) dokumen ringkasan ditunda dan dipertimbangkan kembali hanya bila ada grafik tren multi-bulan atau pengukuran nyata menunjukkan kuota terancam. Opsi (b) agregasi bukan jalur utama karena tidak bisa offline.

Ringkasan bulanan (pemasukan, pengeluaran, arus kas, rasio tabungan, rata-rata, dan proyeksi) mengecualikan transaksi berkategori `saldo-awal`. Saldo dompet tetap memakai transaksi tersebut.

Perhitungan budget dan proyeksi:

```text
remainingBudget = max(0, monthlyLimit - expense kategori yang belum dihapus)
averageDailyExpense = expense bulan ini yang belum dihapus / hari berjalan
projectedMonthlyExpense = averageDailyExpense * jumlah hari bulan ini
safeSpendable = max(0, saldo tersedia - total sisa budget)
```

## Goal dan Kantong Tabungan

Keputusan: kunci goal yang masih punya kantong aktif. Goal tidak boleh dihapus, dibatalkan, atau diselesaikan selama saldo kantong != 0. Kantong `savings` juga tidak boleh di-soft-delete saat saldonya != 0. Untuk mengosongkan, user memilih "Tarik ke dompet" (transfer ke dompet lain) atau "Pakai untuk belanja" (expense langsung dari dompet `savings`; diizinkan). Dengan begitu tidak ada kantong yatim dan uang tidak hilang.

Karena rules tidak memeriksa saldo maupun keberadaan `goalId`, aturan ini ditegakkan oleh fungsi murni `canCloseGoal(goal, wallets)` dan `canArchiveSavingsWallet(wallet)`. Semua jalur hapus/batal/selesai goal dan soft-delete/arsip kantong WAJIB memakai fungsi tersebut.

## Jalur Baca Cloud (D3b-1)

D3b-1 menghubungkan layar ke data Firestore secara read-only. D3b-2 menambahkan jalur tulis dompet/transaksi, onboarding akun baru, nama panggilan, dan perbaikan proyeksi tabungan tanpa riwayat setoran.

- `ensureBootstrap` membuat profil + 9 kategori tanpa dompet bawaan. Dompet pertama dibuat lewat checklist onboarding D3b-2.
- `CloudRepository` memakai satu state bersama `loading | ready | error | wipe-pending` dan satu set listener: profil, wallets, categories, budgets, goals, serta transaksi bulan berjalan. Dua subscriber berbagi listener yang sama; unsubscribe terakhir mematikan semuanya.
- Transaksi bulan berjalan dibaca dengan query `deletedAt == null` + rentang `date` + `orderBy(date, 'desc')` + `limit(1001)`. Hasil dipotong ke 1000 dan `monthTruncated = true` bila ada 1001 dokumen. Saat bulan berganti dan dokumen kembali terlihat, listener transaksi dipasang ulang.
- `cloud-mapper.ts` adalah mapper murni ke `FinanceSnapshot`: `credit` dan `investment` menjadi `kind: 'Bank'`; `savings`, arsip, dan dokumen terhapus tidak masuk daftar dompet; kategori `saldo-awal` disembunyikan; transaksi saldo awal ditandai `isOpeningBalance`; budget tanpa kategori menjadi `Tanpa kategori`; profil tanpa nama menjadi `Sahabat`; goal tanpa tenggat menjadi string kosong.
- `createFinanceRepository` mengembalikan repository demo in-memory bila konfigurasi Firebase tidak lengkap. Bila lengkap, ia membuat sesi anonim, memakai cache Firestore persisten dengan fallback `memoryLocalCache()`, menghubungkan emulator bila diminta, lalu membuat `CloudRepository`. Kegagalan login anonim dilempar sebagai `CloudLoginError`. Firebase hanya dimuat lewat dynamic import setelah konfigurasi tersedia.
- D3b-2 memperbaiki proyeksi tabungan tanpa riwayat: `monthlyHabit <= 0` tidak lagi melempar; status menjadi `tanpa-proyeksi`, `projectedMonths`/`projectedDate` menjadi `null`, saran dihitung dari sisa dan bulan sampai tenggat (tanpa tenggat = 0). UI menampilkan "Belum ada riwayat setoran".
- D3b-2 menambahkan layar akun baru tanpa dompet/transaksi: judul "Mulai dari satu langkah kecil.", checklist tiga langkah dari data nyata, dan tombol "Tambah dompet"; bukan tampilan saldo nol bertumpuk.
- D3b-2 menambahkan sheet nama panggilan "Mau dipanggil apa?" yang bisa dilewati (default "Sahabat") dan sheet tambah dompet dengan nama, jenis, serta saldo awal opsional. Sapaan memakai nama dan jam lokal.

## Jalur Tulis Cloud (D3b-2)

- `FinanceActions` tersedia hanya pada `CloudRepository`; repository demo tetap tanpa aksi tulis. Mode demo menampilkan `"Mode demo: transaksi belum tersimpan."` dan tidak menulis apa pun.
- `createWallet` memetakan `Tunai -> cash`, `Bank -> bank`, `E-wallet -> ewallet`, menulis dompet baru, dan bila saldo awal > 0 juga menulis transaksi `income` berkategori `saldo-awal` dalam batch yang sama. Kategori `saldo-awal` dibaca dulu; bila belum ada, dibuat dalam batch yang sama.
- `createTransaction` mengembalikan ID transaksi baru agar UI bisa memanggil undo. Pengeluaran/pemasukan menulis transaksi + satu dompet; transfer menulis transaksi + dua dompet. Tanggal kosong memakai `localDateString()`.
- `softDeleteTransaction` dan `restoreTransaction` memakai soft delete/restore dengan `version + 1` dan membalik delta saldo dompet. `setDisplayName` menyimpan nama maksimal 80 karakter; nama kosong menjadi `null` dan mapper menampilkan "Sahabat".
- `FinanceState.pendingWrites` bernilai true selama aksi tulis berjalan atau snapshot transaksi masih `metadata.hasPendingWrites`. UI menampilkan indikator kecil "Menunggu koneksi", menutup sheet segera, dan tidak menunggu commit sebelum memberi umpan balik. Metadata-only listener tidak menambah biaya baca dokumen; biaya listener dihitung saat dokumen server ditambah/diubah/dikeluarkan dari hasil query.
- Toast "Tersimpan" + "Urungkan" memakai `softDeleteTransaction`; toast "Dihapus" + "Urungkan" memakai `restoreTransaction`. Transaksi saldo awal berlabel netral, tidak masuk filter Pemasukan, dan tidak bisa dihapus dari detail.

Perkiraan reads/writes per aksi dengan listener aktif dan transaksi bertanggal bulan berjalan (angka action + listener, berdasarkan kode dan [pricing resmi](https://firebase.google.com/docs/firestore/pricing)):

| Aksi | Read aksi | Write | Read listener | Total read |
|---|---:|---:|---:|---:|
| Tambah dompet saldo 0 | 0 | 1 | 1 | 1 |
| Tambah dompet saldo awal > 0 | 1 | 2 | 2 | 3 |
| Catat pengeluaran/pemasukan | 0 | 2 | 2 | 2 |
| Catat transfer | 0 | 3 | 3 | 3 |
| Urungkan catat (soft delete) pengeluaran/pemasukan | 1 | 2 | 2 | 3 |
| Urungkan catat transfer | 1 | 3 | 3 | 4 |

Jika kategori `saldo-awal` belum ada, tambah satu write (kategori) dan satu read listener kategori. Jika tanggal transaksi di luar bulan berjalan, listener transaksi tidak membaca dokumen itu. Angka ini belum diukur ke project nyata karena aturan tugas melarang login/deploy; angka dihitung dari jalur kode dan aturan billing resmi.

## Security Rules

- Semua akses harus login. Kepemilikan ditentukan path: `owns(uid)`.
- Create memvalidasi `hasOnly` (menolak field ekstra), tipe, enum bila ada, panjang, dan nilai. `payment` bukan enum: opsional, string bebas maks 40 karakter.
- Update tidak boleh mengubah `createdAt` pada semua dokumen. Wallet juga tidak boleh mengubah `type` dan `goalId`.
- Dokumen soft-delete memakai siklus create/update/soft delete/restore/hard delete di atas.
- `ai_memory`: create, read, update, delete oleh pemilik; `createdAt` immutable.
- `chat_logs`: create, read, delete oleh pemilik; update selalu ditolak.
- `ai_action_log`: create dan read oleh pemilik; update selalu ditolak; delete hanya setelah `expiresAt` atau saat `users/{uid}.deletionRequestedAt` terisi. Rules memakai `get()` profil; profil tidak ada = ditolak.
- `users/{uid}` (profil): read, create, update, delete oleh pemilik; `deletionRequestedAt` opsional (timestamp string atau `null`); `createdAt` immutable.

## Yang Tidak Dijamin Rules

Rules tidak bisa menjamin hal-hal berikut:

- Integritas saldo: client bisa mengubah `balance` tanpa transaksi yang cocok, atau membuat transaksi tanpa mengubah saldo. Batch atomik hanya menjamin keduanya berhasil/gagal bersama, bukan bahwa nilainya benar. "Hitung ulang saldo" memakai semua transaksi aktif tanpa memandang tanggal, termasuk transaksi bertanggal masa depan.
- Penutupan goal dan kantong: rules tidak memeriksa saldo kantong atau keberadaan `goalId`, jadi aturan "goal/kantong hanya boleh ditutup saat saldo 0" wajib ditegakkan client lewat `canCloseGoal(goal, wallets)` dan `canArchiveSavingsWallet(wallet)` di semua jalur hapus, batal, selesai, soft-delete, dan arsip.
- Integritas referensi: `walletId`, `toWalletId`, `categoryId`, dan `goalId` tidak diperiksa keberadaan atau kepemilikannya oleh rules. Client bisa menulis ID yang tidak ada.
- Urutan/keunikan: rules tidak mencegah dua budget untuk kategori yang sama, dua dompet savings untuk goal yang sama, atau ID duplikat secara logis.
- Waktu server: `createdAt`/`updatedAt`/`deletedAt` adalah string dari client dan bisa dipalsukan saat create; rules hanya mengunci `createdAt` agar tidak berubah saat update. Hanya `expiresAt` pada `ai_action_log` yang dibandingkan dengan `request.time`.
- Keaslian log AI: `ai_action_log` dibuat dari client, jadi isinya bisa dipalsukan atau tidak lengkap. Rules hanya menjamin create-only dan masa simpan; pemilik bisa mengisi `deletionRequestedAt` untuk menghapus log sebelum kedaluwarsa, jadi audit tidak tamper-evident terhadap pemilik.
- Batas akses rules: delete `ai_action_log` memanggil `get()` profil. Emulator menerima batch 10/20/30 delete dengan penanda (get() pada dokumen yang sama tampaknya di-cache), tetapi batas resmi Firestore adalah 20 akses dokumen per batched write; pecah batch jika perlu.
- Filter daftar: client wajib menambahkan `deletedAt == null`. Rules tidak memaksa filter itu.
- Operasi lintas dokumen: "Hapus semua data" tidak atomik. Client harus mengikuti urutan penanda -> data -> `ai_memory`/`chat_logs` -> `ai_action_log` -> profil -> akun login; kegagalan di tengah jalan meninggalkan data sebagian.

Akibatnya, tanpa backend tepercaya, kebenaran saldo dan konsistensi lintas dokumen bergantung pada kode client yang jujur. "Hitung ulang saldo" adalah jalur pemulihan, bukan jaminan.
