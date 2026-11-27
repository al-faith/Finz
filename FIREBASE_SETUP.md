# Setup Finz gratis: Firebase Spark + Cloudflare Workers + Gemini

Checklist ini hanya memakai layanan gratis dan tidak membutuhkan kartu kredit:

- Firebase Spark: Auth, Firestore, Hosting, App Check.
- Cloudflare Workers Free: endpoint AI.
- Google AI Studio: Gemini API key free tier.
- Tidak ada Cloud Functions dan tidak ada Blaze.

## 0. Prasyarat

- [ ] Node.js 24 dan Corepack tersedia.
- [ ] Git tersedia.
- [ ] Akun Google untuk Firebase dan AI Studio.
- [ ] Akun Cloudflare.
- [ ] Project sudah berjalan lokal dengan `corepack pnpm install --frozen-lockfile`.

## 1. Buat project Firebase

- [ ] Buka <https://console.firebase.google.com/>.
- [ ] Pilih **Add project**.
- [ ] Matikan Google Analytics jika tidak diperlukan.
- [ ] Setelah project dibuat, pilih **Add app** > **Web**.
- [ ] Beri nama app, misalnya `Finz Web`.
- [ ] Salin konfigurasi web ke `.env.local`:

```powershell
Copy-Item .env.example .env.local
```

Isi nilai berikut dari Firebase Console:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

- [ ] Pastikan project berada di paket **Spark**, bukan Blaze.

## 2. Aktifkan Authentication

- [ ] Buka **Build** > **Authentication** > **Get started**.
- [ ] Aktifkan **Anonymous**. Ini adalah pintu masuk awal.
- [ ] Aktifkan **Email/Password** untuk pemulihan akun.
- [ ] Aktifkan **Google** dan pilih support email.
- [ ] Tambahkan domain Hosting nanti ke **Authorized domains** jika diminta.

Catatan: kode sudah menyediakan alur tautkan akun (`linkWithCredential`) dan masuk akun lama. Jika email/Google sudah terdaftar, data tamu perangkat akan digabung ke akun tersebut setelah kredensial diverifikasi.

## 3. Buat Firestore

- [ ] Buka **Build** > **Firestore Database** > **Create database**.
- [ ] Pilih mode production.
- [ ] Pilih region terdekat, misalnya `asia-southeast2` (Jakarta).
- [ ] Jangan mengubah rules manual di console; rules akan di-deploy dari `firestore.rules`.

## 4. Aktifkan App Check

- [ ] Buka **Build** > **App Check**.
- [ ] Daftarkan web app.
- [ ] Pilih **reCAPTCHA v3**.
- [ ] Buat site key reCAPTCHA v3 di Google reCAPTCHA.
- [ ] Masukkan site key ke `.env.local`:

```dotenv
VITE_RECAPTCHA_SITE_KEY=
```

- [ ] Untuk development lokal, buka **App Check** > **Debug tokens**, buat token, lalu daftarkan token tersebut.
- [ ] Isi token debug ke `.env.local` hanya untuk lokal:

```dotenv
VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=token-debug-dari-firebase
```

- [ ] Setelah aplikasi berjalan stabil, aktifkan enforcement untuk **Cloud Firestore**.

Jangan enforce App Check sebelum aplikasi client berhasil mengirim token, karena semua pembacaan/penulisan Firestore akan ditolak.

## 5. Buat API key Gemini

- [ ] Buka <https://aistudio.google.com/app/apikey>.
- [ ] Buat API key pada project Google yang sama atau project khusus.
- [ ] Simpan key hanya di Cloudflare Worker.
- [ ] Jangan pernah menaruh key di `.env.local`, kode React, repository, atau chat.

Free tier Gemini dapat memakai data untuk peningkatan layanan. Karena itu aplikasi harus menampilkan consent yang jujur sebelum pengguna memakai AI. Sebelum rilis publik, ganti key free tier dengan key paid tier; kode tidak perlu berubah.

## 6. Buat Cloudflare Worker

- [ ] Buka <https://dash.cloudflare.com/> dan buat akun gratis.
- [ ] Install Wrangler (tidak perlu global jika memakai `npx`):

```powershell
npx wrangler --version
```

- [ ] Login:

```powershell
npx wrangler login
```

- [ ] Edit `worker/wrangler.toml`:

```toml
name = "finz-ai"
main = "src/index.js"
compatibility_date = "2026-11-28"
workers_dev = true

[vars]
FIREBASE_PROJECT_ID = "project-id-firebase-kamu"
GEMINI_MODEL = "gemini-2.5-flash"
ALLOWED_ORIGINS = "http://localhost:5173,https://project-id-firebase-kamu.web.app"
```

- [ ] Simpan API key Gemini sebagai secret Worker:

```powershell
npx wrangler secret put GEMINI_API_KEY
```

- [ ] Deploy dari folder `worker`:

```powershell
Set-Location worker
npx wrangler deploy
```

- [ ] Salin URL Worker, misalnya `https://finz-ai.username.workers.dev`.
- [ ] Masukkan URL itu ke `.env.local`:

```dotenv
VITE_FINZ_AI_ENDPOINT=https://finz-ai.username.workers.dev
```

- [ ] Pastikan `ALLOWED_ORIGINS` berisi domain Hosting Firebase dan `http://localhost:5173`.

Worker memverifikasi Firebase ID token sebelum memanggil Gemini. App Check dikirim dari client sebagai header tambahan; enforcement utama App Check saat ini berada di Firestore.

## 7. Jalankan lokal

- [ ] Install dependensi dengan lockfile pnpm:

```powershell
corepack pnpm install --frozen-lockfile
```

- [ ] Jalankan:

```powershell
corepack pnpm dev
```

- [ ] Buka `http://localhost:5173`.
- [ ] Cek chat AI dan sinkronisasi Firestore.
- [ ] Jalankan test dan build:

```powershell
corepack pnpm test
corepack pnpm build
```

## 8. Deploy Hosting Firebase

- [ ] Login Firebase CLI:

```powershell
npx firebase-tools login
```

- [ ] Pilih project:

```powershell
npx firebase-tools use --add
```

- [ ] Deploy hosting dan rules:

```powershell
npx firebase-tools deploy --only hosting,firestore:rules
```

- [ ] Buka domain Hosting di HP.
- [ ] Pilih **Install app** atau **Tambahkan ke layar utama**.
- [ ] Pastikan URL Hosting sudah masuk `ALLOWED_ORIGINS` Worker.

## 9. Batas free tier yang perlu dipantau

- [ ] Firebase Spark: kuota Firestore dan Hosting terbatas; pantau usage di console.
- [ ] Cloudflare Workers Free: sekitar 100.000 request per hari; tanpa SLA.
- [ ] Rate limit di Worker saat ini disimpan di memori isolate dan tidak tahan restart. Untuk beta ini diterima; nanti bisa dipindah ke Cloudflare KV/Durable Objects.
- [ ] Gemini free tier memiliki kuota dan kebijakan data tersendiri.
- [ ] Tidak ada Cloud Functions, tidak ada Blaze, dan tidak ada penulisan audit log dari server.

## 10. Checklist keamanan sebelum beta

- [ ] App Check Firestore sudah terpasang dan dimonitor.
- [ ] Consent AI ditampilkan sebelum chat pertama.
- [ ] `ALLOWED_ORIGINS` tidak memakai wildcard.
- [ ] Tidak ada API key di bundle client.
- [ ] Firestore rules membatasi data per `request.auth.uid`.
- [ ] Audit log AI memakai aturan create-only.
- [ ] Data user bisa dihapus dan diekspor.
- [ ] Backup/export lokal tersedia sebelum mengaktifkan sinkronisasi.
