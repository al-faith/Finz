# Menyalakan cloud Finz

Finz sudah dapat digunakan langsung sebagai aplikasi PWA. Tanpa konfigurasi cloud, transaksi tetap tersimpan aman di browser perangkat dan bantuan pencatatan lokal tetap tersedia.

Untuk menyalakan sinkronisasi Firebase dan AI bawaan (tanpa pengguna memasukkan API key), lakukan sekali sebagai pemilik aplikasi:

1. Buat project di Firebase Console, lalu tambahkan **Web app**.
2. Aktifkan **Authentication → Anonymous** dan buat database **Cloud Firestore**.
3. Salin `.env.example` menjadi `.env.local`, lalu isi semua nilai `VITE_FIREBASE_*` dari konfigurasi Web app Firebase. Nilai tersebut adalah identifier aplikasi web, bukan rahasia model AI.
4. Pasang dependensi Function dan masuk ke Firebase CLI:

   ```powershell
   npm --prefix functions install
   npx firebase login
   npx firebase use --add
   ```

5. Buat secret untuk Gemini. Jangan pernah meletakkan nilai ini pada `.env.local`, kode React, atau repository:

   ```powershell
   npx firebase functions:secrets:set GOOGLE_GENAI_API_KEY
   ```

6. Bangun dan deploy:

   ```powershell
   npm run build
   npx firebase deploy --only functions,firestore:rules,hosting
   ```

Setelah deploy, buka alamat Hosting Firebase dari HP lalu pilih **Tambahkan ke layar utama** atau **Instal aplikasi**. Finz masuk secara anonim pada perangkat pertama, menyinkronkan data hanya untuk identitas tersebut, dan memanggil AI melalui Cloud Function. API key Gemini tetap berada di server.

Sebelum produksi, aktifkan App Check serta tetapkan anggaran/kuota Google Cloud agar penggunaan AI tidak disalahgunakan.
