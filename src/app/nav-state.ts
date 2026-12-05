import type { AppRoute } from './router';

export type NavState = 'expanded' | 'collapsed';

export interface NavSignals {
  screen: AppRoute;
  scrollDelta?: number;
  atTop?: boolean;
  keyboardOpen?: boolean;
  tapped?: boolean;
  tabSelected?: boolean;
  elapsed?: number;
}

export const NAV_SCROLL_THRESHOLD = 24;
export const NAV_AUTO_COLLAPSE_MS = 5_000;

export function nextNavState(state: NavState, signals: NavSignals): NavState {
  if (signals.screen === 'sen') {
    if (signals.keyboardOpen) return 'collapsed';
    if (signals.tabSelected) return 'collapsed';
    if (signals.tapped) return 'expanded';
    if ((signals.elapsed ?? 0) >= NAV_AUTO_COLLAPSE_MS) return 'collapsed';
    return state;
  }

  if (signals.tapped) return 'expanded';
  if (signals.atTop) return 'expanded';
  if ((signals.scrollDelta ?? 0) > NAV_SCROLL_THRESHOLD) return 'collapsed';
  if ((signals.scrollDelta ?? 0) < 0) return 'expanded';
  return state;
}
