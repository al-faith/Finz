# src/auth

Ekstraksi kode login/penautan akun dari `finz/lib/firebase.ts` (Langkah 2 pembersihan).

## Isi

- `firebase.ts`: inisialisasi Firebase App dari `import.meta.env.VITE_FIREBASE_*`, lazy (tidak berjalan saat modul diimpor), plus Auth dan koneksi emulator.
- `auth-actions.ts`: `createAuthActions` (tautkan email/Google, masuk email/Google, reset password, keluar), `getOrSignInAnonymousUser`, dan helper error/reload. Logika auth dipindah apa adanya; dependensi storage disuntik lewat `AuthStateBridge`.
- `types.ts`: `FinzAccount`, `FinzAuthActions`, `AuthStateBridge`, `FinzAuthSession`.

## Status

- Belum dipasang ke `/app` dan tidak diimpor dari `/app`; bundle Firebase tidak ikut.
- Belum teruji runtime: belum ada project Firebase/emulator yang berjalan.
- `finz/lib/firebase.ts` belum diubah; salinan lama tetap dipakai UI lama sampai Langkah 3/4.

## Env

Wajib: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.

Opsional: `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`.

Emulator: `VITE_USE_FIREBASE_EMULATOR=true`, `VITE_FIREBASE_EMULATOR_HOST` (default `127.0.0.1`).

## Tidak dipindah

App Check, pemanggil Worker `VITE_FINZ_AI_ENDPOINT`, `FirebaseSyncedStorage`, bootstrap Firestore, dan fallback AI lokal tetap di luar `src/auth/`; lihat laporan Langkah 2.
