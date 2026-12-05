export const AMOUNT_FONT_BASE_REM = 0.875;
export const AMOUNT_FONT_MIN_REM = 0.75;
export const AMOUNT_FONT_STEP_REM = 0.0625;
export const AMOUNT_MAX_CHAR_WIDTH_EM = 0.68;

export function amountFontStep(teks: string): number {
  const length = Array.from(teks).length;
  if (length <= 11) return AMOUNT_FONT_BASE_REM;
  if (length <= 15) return AMOUNT_FONT_BASE_REM - AMOUNT_FONT_STEP_REM;
  return AMOUNT_FONT_MIN_REM;
}

export function amountTextWidthPx(teks: string, fontSizeRem = amountFontStep(teks)): number {
  return Math.ceil(Array.from(teks).length * AMOUNT_MAX_CHAR_WIDTH_EM * fontSizeRem * 16);
}

export function amountFontClass(teks: string): string {
  const size = amountFontStep(teks);
  if (size === AMOUNT_FONT_MIN_REM) return 'fz-amount-value fz-amount-value-small';
  if (size < AMOUNT_FONT_BASE_REM) return 'fz-amount-value fz-amount-value-mid';
  return 'fz-amount-value';
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatMonthYear(value: string): string {
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatDateShort(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function getGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat pagi';
  if (hour >= 11 && hour < 15) return 'Selamat siang';
  if (hour >= 15 && hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'SA';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}
