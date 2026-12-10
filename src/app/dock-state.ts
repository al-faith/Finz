export type DockMode = 'expanded' | 'collapsed';
export type SenDockMode = 'chat' | 'nav';

export type SenDockEvent =
  | 'tap-nav'
  | 'tap-chat'
  | 'select-tab'
  | 'keyboard-open'
  | 'escape';

export interface ScrollTrack {
  mode: DockMode;
  lastTop: number;
  anchorTop: number;
}

export const DOCK_COLLAPSE_DISTANCE = 32;
export const DOCK_EXPAND_DISTANCE = 12;
export const DOCK_TOP_EPSILON = 4;

export function createScrollTrack(top = 0): ScrollTrack {
  const safeTop = sanitizeTop(top);
  return {
    mode: 'expanded',
    lastTop: safeTop,
    anchorTop: safeTop,
  };
}

function sanitizeTop(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

export function trackScroll(track: ScrollTrack, rawTop: number): ScrollTrack {
  const top = sanitizeTop(rawTop);

  if (top <= DOCK_TOP_EPSILON) {
    return {
      mode: 'expanded',
      lastTop: top,
      anchorTop: top,
    };
  }

  const delta = top - track.lastTop;
  if (delta === 0) return track;

  let anchorTop = track.anchorTop;
  const wasDown = track.lastTop >= track.anchorTop;
  const movingDown = delta > 0;

  if (movingDown !== wasDown) {
    anchorTop = track.lastTop;
  }

  const travel = top - anchorTop;
  let mode = track.mode;

  if (travel >= DOCK_COLLAPSE_DISTANCE) {
    mode = 'collapsed';
    anchorTop = top;
  } else if (travel <= -DOCK_EXPAND_DISTANCE) {
    mode = 'expanded';
    anchorTop = top;
  }

  return {
    mode,
    lastTop: top,
    anchorTop,
  };
}

export function nextSenDock(_state: SenDockMode, event: SenDockEvent): SenDockMode {
  if (event === 'tap-nav') return 'nav';
  return 'chat';
}
