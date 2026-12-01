# Finz

Finz adalah PWA keuangan pribadi berbahasa Indonesia. Pencatatan bisa manual atau lewat chat AI, dengan Firebase Spark + Cloudflare Worker + Gemini free tier. Tidak ada Cloud Functions dan tidak ada Firebase AI Logic.

## Status

- Auth Email/Password, Google, anonymous, tautkan akun, reset password, dan logout sudah ada.
- Firestore memakai offline persistence.
- Koleksi bertipe sudah tersedia: `profiles`, `wallets`, `categories`, `transactions`, `budgets`, `goals`, `recurring_rules`, `debts`, `ai_memory`, `ai_action_log`, `chat_logs`.
- Security Rules ketat dan test emulator sudah ada.
- Seed data demo tersedia.
- UI lama masih memakai dokumen kompatibilitas `users/{uid}/app/finz`; migrasi UI ke koleksi baru adalah milestone berikutnya.

## Prasyarat

- Node.js 24+
- pnpm 12 lewat Corepack
- Java 21 untuk Firestore Emulator. Tanpa Java, test rules tidak bisa dijalankan.
- Akun Firebase dan Cloudflare. Keduanya punya paket gratis tanpa kartu kredit.

```powershell
corepack enable
corepack pnpm install
```

Jika Java belum terpasang, unduh Temurin JRE 21, ekstrak, lalu set `JAVA_HOME` ke folder JRE sebelum menjalankan emulator.

## Mulai Cepat

```powershell
Copy-Item .env.example .env.local
corepack pnpm dev
```

Isi variabel `VITE_FIREBASE_*` dari Firebase Console. Tanpa konfigurasi Firebase, Finz tetap berjalan lokal di perangkat.

## Langkah Console Firebase

1. Buka [Firebase Console](https://console.firebase.google.com/), buat project baru.
2. Pastikan project memakai paket **Spark** dan tidak mengaktifkan billing.
3. Tambahkan aplikasi Web. Salin `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, dan `appId` ke `.env.local`.
4. Buka **Authentication > Sign-in method**. Aktifkan:
   - Email/Password
   - Google
   - Anonymous
5. Buka **Authentication > Settings > Authorized domains**. Pastikan domain Hosting dan `localhost` ada.
6. Buka **Firestore Database**. Buat database mode production di region terdekat.
7. Deploy rules dan index dari repo:

```powershell
corepack pnpm exec firebase login
corepack pnpm exec firebase use --add
corepack pnpm exec firebase deploy --only firestore:rules,firestore:indexes
```

8. Buka **App Check**. Daftarkan provider reCAPTCHA v3 untuk aplikasi Web. Salin site key ke `VITE_RECAPTCHA_SITE_KEY`.
9. Setelah aplikasi berjalan dan App Check mengirim token, aktifkan enforcement untuk **Cloud Firestore**. Jangan aktifkan enforcement sebelum aplikasi mengirim token.
10. Untuk pengembangan lokal, daftarkan debug token App Check, lalu isi `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN`. Jangan commit token asli.
11. Buka **Hosting**, lalu deploy:

```powershell
corepack pnpm build
corepack pnpm exec firebase deploy --only hosting
```

Tidak ada langkah Cloud Functions. Folder `functions/` memang tidak dipakai.

## Struktur Data

Data berada di subkoleksi `users/{uid}/...`; profil memakai UID sebagai document ID. Tidak ada field `userId` di dokumen.

```text
users/{uid}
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

Field penting:

- `transactions`: `type` (`income`, `expense`, `transfer`), `amount` integer positif, `walletId`, `toWalletId`, `categoryId`, `note`, `date` (`YYYY-MM-DD`), `source`, `description`, `payment`, `deletedAt`, `version`, `createdAt`, `updatedAt`.
- `wallets`: `name`, `type`, `balance`, `currency: IDR`, `archived`, `sortOrder`, `goalId`, `deletedAt`, `version`.
- `categories`: `name`, `type`, `icon`, `color`, `isDefault`, `archived`, `deletedAt`, `version`. Kategori `saldo-awal` bertipe income dan disembunyikan dari pilihan.
- `budgets`: `categoryId`, `monthlyLimit`, `deletedAt`, `version`.
- `goals`: `title`, `targetAmount`, `deadline`, `status`, `deletedAt`, `version`; terkumpul dihitung dari saldo dompet `savings` dengan `goalId` yang sama.
- `ai_action_log`: append-only, `before`, `after`, `kind`, `originActionId`, `createdAt`, `expiresAt`. Rules menolak update dan delete.
- `chat_logs`: log percakapan user dan AI; bisa dihapus user.

Detail desain ada di `DATA_MODEL.md`.

## Security Rules

Rules di `firestore.rules` memvalidasi:

- `request.auth.uid` harus sama dengan `userId` dokumen.
- `amount`, `monthlyLimit`, `targetAmount`, dan `principal` harus integer positif.
- `type`, `source`, `payment`, `status`, dan field enum lain harus nilai yang dikenal.
- Transfer wajib punya `toWalletId`, tidak boleh sama dengan `walletId`, dan tidak boleh punya kategori.
- Field wajib dan `createdAt`/`updatedAt` harus ada.
- `ai_action_log` hanya boleh dibuat, tidak boleh diubah atau dihapus.
- `profiles/{uid}` hanya boleh ditulis oleh UID tersebut.

Karena Firestore Rules bukan filter, query list harus selalu menyertakan `where('userId', '==', uid)`. Repository di `src/data/v2/firestore-store.ts` sudah melakukannya.

## Emulator dan Test

Jalankan emulator:

```powershell
$env:JAVA_HOME = "C:\path\ke\jre-21"
corepack pnpm emulators
```

Di terminal lain:

```powershell
corepack pnpm test
corepack pnpm test:rules
```

Hasil yang diharapkan saat ini:

- `pnpm test`: 23 test logika uang, parser, dan tool AI.
- `pnpm test:rules`: 13 test Firestore Emulator, termasuk user A tidak bisa membaca atau menulis data user B.

Test rules memakai `@firebase/rules-unit-testing` dan menjalankan emulator lewat `firebase emulators:exec`.

## Seed Data Demo

Seed membutuhkan akun email/password. Untuk emulator:

```powershell
$env:JAVA_HOME = "C:\path\ke\jre-21"
corepack pnpm emulators
```

Di terminal lain, pastikan `.env.local` berisi:

```dotenv
VITE_USE_FIREBASE_EMULATOR=true
SEED_EMAIL=demo@finz.local
SEED_PASSWORD=demo12345
SEED_DISPLAY_NAME=Sahabat
```

Lalu:

```powershell
corepack pnpm seed
```

Seed membuat profil Sahabat, 3 dompet utama dan 2 kantong target, 9 kategori default termasuk saldo awal, 8 transaksi bulan ini plus saldo awal bulan lalu, 1 anggaran, dan 2 target. Seed memakai ID deterministik dan hanya menulis dokumen yang belum ada sehingga aman dijalankan ulang.

Jangan memakai seed di project produksi tanpa mengganti email dan password.

## AI Worker

AI tidak pernah dipanggil langsung dari client.

```powershell
cd worker
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Isi `VITE_FINZ_AI_ENDPOINT` dengan URL Worker. Worker memverifikasi Firebase ID token, memakai `GEMINI_API_KEY` sebagai secret, dan membatasi request per user. Detail ada di `FIREBASE_SETUP.md`.

## Offline

`getFinzFirestore()` memakai `persistentLocalCache` dan `persistentMultipleTabManager`. Penulisan saat offline disimpan di IndexedDB dan disinkronkan saat koneksi kembali. Mode tanpa Firebase tetap memakai penyimpanan lokal lama.

## Batasan Mode Gratis

- Tidak ada backend tepercaya. Audit `ai_action_log` dibuat client dan hanya dilindungi create-only rules.
- Gemini free tier dapat memakai data untuk peningkatan layanan. Consent dan migrasi ke paid tier wajib diselesaikan sebelum rilis publik.
- App Check harus diaktifkan di Console setelah aplikasi stabil.
- `ai_action_log` tidak bisa dihapus; kebijakan retensi/TTL final belum diputuskan.
- UI baru untuk dompet, transfer, kategori custom, budget, dan goal belum dihubungkan ke koleksi v2.

## Troubleshooting

**`firebase` tidak dikenal**

```powershell
corepack pnpm exec firebase --version
```

**Emulator gagal karena Java**

Set `JAVA_HOME` ke JRE 21, lalu buka terminal baru.

**`permission-denied` saat aplikasi berjalan**

Deploy `firestore.rules`, pastikan login, dan pastikan dokumen memiliki `userId` yang sama dengan UID.

**`The query requires an index`**

Deploy `firestore.indexes.json` atau tunggu Firebase membuat index dari link error.

**App Check menolak request**

Pastikan site key benar, domain terdaftar, dan enforcement baru diaktifkan setelah token berhasil terkirim.

## Perintah

```powershell
corepack pnpm dev
corepack pnpm build
corepack pnpm test
corepack pnpm test:rules
corepack pnpm test:all
corepack pnpm emulators
corepack pnpm seed
```

