import type { AppRoute } from './router';

export function navIndex(route: AppRoute): number | null {
  if (route === 'home') return 0;
  if (route === 'transactions') return 1;
  if (route === 'sen') return 3;
  if (route === 'savings') return 4;
  return null;
}

export function clampNavDx(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(10_000, Math.max(-10_000, value));
}
