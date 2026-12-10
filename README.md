<div align="center">

![Finz Banner](docs/finz-banner.svg)

<br />

[![Live App](https://img.shields.io/badge/Coba%20Langsung-myfinz--our.web.app-3B2418?style=for-the-badge&labelColor=2C1912)](https://myfinz-our.web.app)
[![License: MIT](https://img.shields.io/badge/Lisensi-MIT-D99A1E?style=for-the-badge&labelColor=2C1912)](LICENSE)
[![Cost: Rp 0](https://img.shields.io/badge/Biaya%20Infrastruktur-Rp%200-2C4A7A?style=for-the-badge&labelColor=2C1912)](#-arsitektur-100-gratis-rp-0)

<p align="center">
  <img src="https://img.shields.io/badge/React%2019-3B2418?style=flat-square&logo=react&logoColor=F8EFE6" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3B2418?style=flat-square&logo=typescript&logoColor=F8EFE6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-3B2418?style=flat-square&logo=vite&logoColor=F8EFE6" alt="Vite" />
  <img src="https://img.shields.io/badge/Firebase%20Spark-D99A1E?style=flat-square&logo=firebase&logoColor=211A16" alt="Firebase Spark" />
  <img src="https://img.shields.io/badge/Vercel%20%2F%20Cloudflare-2C1912?style=flat-square&logo=vercel&logoColor=F8EFE6" alt="Vercel" />
  <img src="https://img.shields.io/badge/Gemini%20API-2C4A7A?style=flat-square&logo=googlegemini&logoColor=F8EFE6" alt="Gemini API" />
</p>

**Finz** adalah aplikasi web progresif (**PWA**, mobile-first & nyaman di laptop) untuk pencatatan dan analisis keuangan pribadi berbahasa Indonesia, ditemani asisten AI bernama **Sen**.

Dibangun dengan prinsip **tenang, jujur, deterministik, dan Rp 0** — tanpa kartu kredit, tanpa iklan, tanpa Cloud Functions berbayar.

</div>

---

## Mengapa Finz?

| Prinsip | Penerapan di Finz |
| :--- | :--- |
| **Manual tetap jalur utama** | Form **Catat manual** selalu tersedia satu ketuk dari tombol `+` di tengah. **Sen** adalah pintasan cerdas lewat chat & foto struk, bukan pengganti kontrol pengguna. |
| **Uang dihitung kode, bukan AI** | LLM hanya memahami bahasa alami dan memanggil *tool*. Seluruh saldo, arus kas, proyeksi tabungan, dan persentase dihitung oleh fungsi deterministik yang diuji otomatis. |
| **Aksi aman & bisa diurungkan** | Aksi sensitif (hapus, massal, tarik tabungan, baca foto struk) **wajib kartu konfirmasi**. Aksi otomatis dilengkapi tombol **Urungkan** hingga 30 hari. |
| **Identitas "Soga & Kunyit"** | Palet hangat khas kertas, kayu soga, kunyit, indigo, dan bata — bebas ungu neon, bebas warna hijau generik, bebas gradien dekoratif, dengan mode terang & gelap berkontras tinggi. |

---

## Fitur Utama

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Beranda & Multi-Dompet</h3>
      <ul>
        <li>Ringkasan <strong>Saldo tersedia</strong> real-time terpisah dari kantong tabungan.</li>
        <li>Kelola dompet <em>Tunai</em>, <em>Bank</em>, dan <em>E-wallet</em> (tambah, ubah nama, hapus) langsung dari Beranda, Pengaturan, atau lewat Sen.</li>
        <li>Pembukaan cepat dengan cache lokal + sinkronisasi offline Firestore.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Asisten AI Sen <img src="public/icons/sen-logo.png" width="22" align="absmiddle" alt="Sen" /></h3>
      <ul>
        <li>Catat satu atau banyak transaksi dari bahasa sehari-hari (<em>"kopi 25rb, bensin 50rb kemarin"</em>).</li>
        <li><strong>Baca foto struk</strong> — dikompres di client (maks 1280px JPEG, EXIF dibuang, tidak disimpan di server) & selalu dikonfirmasi sebelum disimpan.</li>
        <li>Bisa bikin dompet baru, setor/tarik tabungan, dan memandu cara pakai fitur Finz.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Riwayat & Analisis Periode</h3>
      <ul>
        <li>Periode fleksibel: <strong>Bulan</strong>, <strong>Tahun</strong>, 7/30/90 hari, atau rentang kustom.</li>
        <li>Grafik SVG ringan tanpa library eksternal: batang arus kas, kategori terbesar, dan garis pengeluaran harian.</li>
        <li>Indikator status keborosan (<em>Hemat</em>, <em>Seimbang</em>, <em>Boros</em>) & filter 1 baris.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Tabungan, Anggaran & Akun</h3>
      <ul>
        <li>Setiap target punya <strong>kantong tabungan terpisah</strong> lengkap dengan proyeksi penyelesaian & saran setoran bulanan.</li>
        <li>Atur anggaran bulanan, kategori kustom, hitung ulang saldo, ekspor <strong>JSON/CSV</strong>, dan hapus semua data.</li>
        <li>Mulai cepat sebagai <strong>Akun tamu</strong> lalu tautkan ke <strong>Google</strong> kapan saja tanpa kehilangan data.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Identitas Visual — *Soga & Kunyit*

| Peran | Nama | Hex (Terang) | Hex (Gelap) | Penggunaan |
| :--- | :--- | :---: | :---: | :--- |
| Latar kertas | **Kertas** | `#F5EFE4` | `#16110E` | Kanvas utama aplikasi |
| Permukaan | **Kartu** | `#FFFCF6` | `#211A16` | Kartu, lembar, navigasi kapsul |
| Aksen utama | **Soga** | `#3B2418` | `#3B2418` | Kartu saldo, tombol primer, logo |
| Aksen hangat | **Kunyit** | `#D99A1E` | `#E0A52B` | Sorotan tab aktif, progres, status hemat |
| Pemasukan | **Indigo** | `#2C4A7A` | `#93B4E3` | Khusus angka & batang pemasukan |
| Pengeluaran | **Bata** | `#B4432B` | `#EE9A84` | Khusus angka, grafik, & peringatan pengeluaran |

Tipografi: **Young Serif** untuk sapaan/judul utama & **Plus Jakarta Sans** (*tabular + lining numerals*) untuk isi dan seluruh angka uang. Seluruh animasi murni `transform` & `opacity` tanpa library animasi eksternal.

---

## Arsitektur (100% Gratis — Rp 0)

```mermaid
flowchart LR
  PWA["Finz PWA\n(React 19 + Vite + SW)"]
  Auth["Firebase Auth\n(Anonymous & Google)"]
  DB["Cloud Firestore\n(asia-southeast2 · Spark)"]
  Proxy["AI Proxy\n(Vercel sin1 / Cloudflare Worker)"]
  Gemini["Google Gemini API\n(Free Tier · Function Calling)"]

  PWA -->|Login & Token| Auth
  PWA -->|Baca/Tulis + Cache Offline| DB
  PWA -->|Bearer ID Token + Pesan/Foto| Proxy
  Proxy -->|Verifikasi RS256 JWKS| Auth
  Proxy -->|GEMINI_API_KEY Secret| Gemini
```

- Kunci `GEMINI_API_KEY` **tidak pernah** masuk ke kode client maupun `.env.local` — hanya disimpan sebagai *Secret* di server proxy.
- Tersedia 2 opsi proxy siap pakai di repo:
  - [`vercel-ai/`](vercel-ai/) — **Vercel Hobby (`sin1` Singapura)**: direkomendasikan untuk pengguna di Indonesia karena dapat diakses langsung tanpa perlu mengubah DNS.
  - [`worker/`](worker/) — **Cloudflare Workers**: alternatif gratis (catatan: domain `*.workers.dev` diblokir oleh sebagian ISP Indonesia tanpa Secure DNS).

---

## Mulai Cepat (Lokal)

### Prasyarat
- **Node.js 24+** & **pnpm** via Corepack (`corepack enable`)
- **Java 21+** *(opsional, khusus untuk menjalankan Firestore Emulator & tes Security Rules)*
- Akun **Firebase Spark** (gratis) dan **Vercel Hobby** / **Cloudflare** (gratis)

### 1. Instalasi & Jalankan Lokal

```powershell
corepack enable
corepack pnpm install
Copy-Item .env.example .env.local
corepack pnpm dev --host 0.0.0.0
```

Buka `http://localhost:5173/app`. Tanpa mengisi `.env.local`, Finz otomatis berjalan dalam **mode demo** (data tidak disimpan ke cloud).

### 2. Setup Firebase Spark (Rp 0)

1. Buat project di [Firebase Console](https://console.firebase.google.com/) (paket **Spark**, tanpa billing).
2. Salin konfigurasi Web App (`VITE_FIREBASE_*`) ke `.env.local`.
3. Buka **Authentication > Sign-in method**, lalu aktifkan **Anonymous** dan **Google**.
4. Buka **Firestore Database**, buat database mode production.
5. Deploy Security Rules, indeks, dan Hosting:

```powershell
corepack pnpm exec firebase login
corepack pnpm exec firebase deploy --only firestore:rules,firestore:indexes --project <project-id>
corepack pnpm build
corepack pnpm exec firebase deploy --only hosting --project <project-id>
```

### 3. Deploy Proxy AI Sen di Vercel Hobby (Rp 0, Tanpa DNS)

```powershell
cd vercel-ai
npx vercel login
npx vercel link --yes --project finz-ai
npx vercel env add GEMINI_API_KEY production
npx vercel --prod
```

Tempel URL produksi Vercel (`https://<nama-project>.vercel.app`) ke `VITE_FINZ_AI_ENDPOINT` di `.env.local`, lalu jalankan `corepack pnpm build` dan deploy ulang Hosting.

> **Transparansi Privasi AI:** Pada paket gratis Gemini API, pesan dan foto struk yang dikirim ke Sen diproses oleh Google dan dapat digunakan Google untuk perbaikan produk. Finz menampilkan persetujuan eksplisit sebelum percakapan pertama dan tidak pernah menyimpan file foto struk di server.

---

## Struktur Data & Keamanan

Seluruh data pengguna tersimpan terisolasi di bawah `users/{uid}/...` dengan soft delete (`deletedAt`), angka uang integer rupiah, saldo dompet atomik (`increment()` dalam satu batch bersama transaksi), dan `ai_action_log` create-only berumur 30 hari. Rincian lengkap ada di [DATA_MODEL.md](DATA_MODEL.md).

---

## Verifikasi & Pengujian

```powershell
corepack pnpm test        # Tes unit domain uang, riwayat, tabungan, auth, validator AI, proxy & UI guard
corepack pnpm test:rules  # Tes Firestore Security Rules di Emulator (butuh Java)
corepack pnpm test:store  # Tes CloudRepository & Firestore store di Emulator (butuh Java)
corepack pnpm verify      # Menjalankan tsc + seluruh tes + production build
corepack pnpm smoke       # Tes asap browser Playwright lintas 5 viewport (terang & gelap)
```

---

## Pembuat & Lisensi

<div align="center">

Digagas dan dipimpin oleh **[Fielette (`@Al-Faith`)](https://github.com/Al-Faith)** — *Creator & Product Lead*

Dirilis secara open source di bawah lisensi **[MIT](LICENSE)**.

</div>
