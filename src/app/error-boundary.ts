export const ERROR_SCREEN_COPY = {
  title: 'Terjadi masalah saat menampilkan halaman.',
  body: 'Coba muat ulang. Jika masih terjadi, tutup lalu buka lagi aplikasinya.',
  action: 'Muat ulang',
} as const;

export function reloadPage(reload: () => void = () => window.location.reload()): void {
  reload();
}
