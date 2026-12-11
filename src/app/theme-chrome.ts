export type ResolvedTheme = 'light' | 'dark';

export const CHROME_COLORS = {
  light: {
    normal: '#EFE8DC',
    dimmed: '#767069',
  },
  dark: {
    normal: '#0B0908',
    dimmed: '#040303',
  },
} as const;

let currentTheme: ResolvedTheme = 'light';
let openSheetCount = 0;

export function resolveChromeColor(theme: ResolvedTheme, sheetOpen: boolean): string {
  return sheetOpen ? CHROME_COLORS[theme].dimmed : CHROME_COLORS[theme].normal;
}

function applyChromeToDocument(): void {
  if (typeof document === 'undefined') return;
  const barColor = resolveChromeColor(currentTheme, openSheetCount > 0);
  const bgColor = CHROME_COLORS[currentTheme].normal;

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  if (meta.content !== barColor) {
    meta.content = barColor;
  }

  document.documentElement.style.backgroundColor = bgColor;
  document.documentElement.style.colorScheme = currentTheme;
  if (document.body) {
    document.body.style.backgroundColor = bgColor;
  }
}

export function syncThemeChrome(theme: ResolvedTheme): void {
  currentTheme = theme;
  applyChromeToDocument();
}

export function pushSheetChrome(): void {
  openSheetCount += 1;
  applyChromeToDocument();
}

export function popSheetChrome(): void {
  openSheetCount = Math.max(0, openSheetCount - 1);
  applyChromeToDocument();
}
