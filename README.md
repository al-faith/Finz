# Finz

Finz adalah aplikasi keuangan pribadi berbasis web (PWA, mobile-first, nyaman di laptop) berbahasa Indonesia dengan asisten AI bernama **Sen**. Dirancang 100% gratis (Rp 0) menggunakan **Firebase Spark** (Auth, Firestore, Hosting) + **Cloudflare Worker** + **Gemini API free tier** (tanpa Cloud Functions dan tanpa kartu kredit).

## Fitur Utama

- **Beranda:** ringkasan saldo tersedia, arus kas bulan berjalan, anggaran, target tabungan, dan transaksi terakhir.
- **Catat manual (jalur utama):** form pemasukan, pengeluaran, dan transfer antar dompet dengan keypad nominal, pemilih dompet, kategori, dan kalender kustom.
- **Riwayat & analisis transaksi:** periode fleksibel (Bulan, Tahun, 7/30/90 hari, rentang kustom), grafik batang pemasukan/pengeluaran, komposisi per kategori, grafik harian, status keborosan, dan filter 1 baris.
- **Tabungan & kantong terpisah:** setiap target punya kantong tabungan sendiri (tidak bercampur dengan saldo tersedia), setor/tarik, proyeksi selesai, saran setoran bulanan, serta proteksi penutupan bila saldo belum nol.
- **Asisten AI Sen:** catat/hapus transaksi, setor/tarik tabungan, dan baca **foto struk** (dikompres di client maks 1280px JPEG, EXIF dibuang, tidak disimpan). Semua hitungan uang dilakukan kode deterministik; aksi sensitif (hapus, massal, tarik, foto struk) wajib konfirmasi, dan aksi otomatis punya tombol **Urungkan** 30 hari.
- **Pengaturan & akun:** tautkan/masuk akun **Google** (atau mulai cepat sebagai akun tamu), kelola dompet, anggaran bulanan, kategori kustom, tema terang/gelap, hitung ulang saldo, ekspor JSON/CSV, dan hapus semua data.

## Prasyarat

- Node.js 24+
- pnpm lewat Corepack (`corepack enable`)
- Java 21+ (khusus jika ingin menjalankan Firestore Emulator & tes rules)
- Akun Firebase (paket **Spark**, gratis) dan Cloudflare Workers (paket gratis)

```powershell
corepack enable
corepack pnpm install
```

## Menjalankan Secara Lokal

1. Salin konfigurasi contoh ke `.env.local` (file ini diabaikan oleh git):

```powershell
Copy-Item .env.example .env.local
```

2. Isi `VITE_FIREBASE_*` dari Firebase Console dan `VITE_FINZ_AI_ENDPOINT` dengan URL Cloudflare Worker milikmu. Tanpa konfigurasi Firebase, Finz otomatis berjalan dalam mode demo (data tidak disimpan).
3. Jalankan server lokal:

```powershell
corepack pnpm dev --host 0.0.0.0
```

Buka `http://localhost:5173/app`.

## Setup Firebase (Spark — Gratis)

1. Buka [Firebase Console](https://console.firebase.google.com/), buat project paket **Spark**.
2. Buka **Authentication > Sign-in method**, lalu aktifkan:
   - **Anonymous** (untuk akun tamu)
   - **Google** (untuk tautkan akun & masuk lintas perangkat)
3. Buka **Authentication > Settings > Authorized domains**, pastikan `localhost` dan domain Hosting (`<project-id>.web.app`) terdaftar.
4. Buka **Firestore Database**, buat database mode production.
5. Deploy rules, indeks, dan Hosting:

```powershell
corepack pnpm exec firebase login
corepack pnpm exec firebase deploy --only firestore:rules,firestore:indexes --project <project-id>
corepack pnpm build
corepack pnpm exec firebase deploy --only hosting --project <project-id>
```

## Setup Cloudflare Worker untuk Sen AI

Kunci Gemini **tidak pernah** ditaruh di kode client atau `.env.local`; hanya disimpan sebagai secret Cloudflare Worker.

```powershell
cd worker
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Lalu tempel URL Worker (`https://finz-ai.<subdomain>.workers.dev`) ke `VITE_FINZ_AI_ENDPOINT` di `.env.local`.

> **Catatan privasi & jaringan:** Pada paket gratis Gemini, pesan teks dan foto struk yang dikirim ke Sen diproses oleh Google dan dapat dipakai Google untuk perbaikan produk. Selain itu, beberapa ISP di Indonesia memblokir domain `*.workers.dev` secara default jika pengguna tidak mengaktifkan Secure DNS (1.1.1.1 / Google DNS).

## Struktur Data

Seluruh data tersimpan di subkoleksi `users/{uid}/...` dengan soft delete (`deletedAt`), angka uang integer, dan `ai_action_log` create-only (TTL 30 hari). Rincian skema ada di [DATA_MODEL.md](DATA_MODEL.md).

## Verifikasi & Tes

```powershell
corepack pnpm test        # tes unit logika, domain, UI guard, AI validator, auth
corepack pnpm test:rules  # tes Firestore Security Rules (butuh Java)
corepack pnpm test:store  # tes CloudRepository & store di Emulator (butuh Java)
corepack pnpm verify      # tsc + semua tes + build
corepack pnpm smoke       # tes asap browser lintas viewport
```

## Lisensi

[MIT](LICENSE)
