export type AppRoute = 'home' | 'transactions' | 'sen' | 'savings' | 'settings';

export const APP_ROUTES: Record<AppRoute, string> = {
  home: '/app',
  transactions: '/app/transaksi',
  sen: '/app/sen',
  savings: '/app/tabungan',
  settings: '/app/pengaturan',
};

export function parseAppRoute(pathname = window.location.pathname): AppRoute {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === APP_ROUTES.transactions) return 'transactions';
  if (path === APP_ROUTES.sen) return 'sen';
  if (path === APP_ROUTES.savings) return 'savings';
  if (path === APP_ROUTES.settings) return 'settings';
  return 'home';
}

export function isAppRoute(pathname = window.location.pathname): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === '/app' || path.startsWith('/app/');
}
