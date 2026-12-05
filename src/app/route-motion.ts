import type { AppRoute } from './router';

const ROUTE_ORDER: Record<AppRoute, number> = {
  home: 0,
  transactions: 1,
  sen: 2,
  savings: 3,
  settings: 4,
};

export type SlideDirection = 'from-left' | 'from-right';

export function slideDirection(from: AppRoute, to: AppRoute): SlideDirection {
  if (to === 'settings') return 'from-right';
  if (from === to) return 'from-right';
  return ROUTE_ORDER[to] > ROUTE_ORDER[from] ? 'from-right' : 'from-left';
}
