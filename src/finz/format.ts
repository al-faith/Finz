const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Math.round(value));
}

export function formatCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000_000) return `Rp${(value / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  if (Math.abs(value) >= 1_000_000) return `Rp${(value / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  if (Math.abs(value) >= 1_000) return `Rp${Math.round(value / 1_000)} rb`;
  return formatRupiah(value);
}

export function formatDate(iso: string, withYear = false): string {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return iso;
  return `${day} ${MONTHS_SHORT[month - 1]}${withYear ? ` ${year}` : ''}`;
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function monthName(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return `${MONTHS_LONG[(month ?? 1) - 1]} ${year}`;
}

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function todayLabel(): string {
  const date = new Date();
  return `${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
}
