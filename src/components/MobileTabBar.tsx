import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  createScrollTrack,
  trackScroll,
  type DockMode,
  type ScrollTrack,
} from '../app/dock-state';
import type { AppRoute } from '../app/router';
import { Icon } from './Icon';
import { activeDockIcon, NavTabs } from './NavTabs';

export function MobileTabBar({
  screen,
  active,
  fromSen = false,
  onNavigate,
  onCatat,
}: {
  screen: AppRoute;
  active: AppRoute;
  fromSen?: boolean;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
}) {
  const [mode, setMode] = useState<DockMode>('expanded');
  const [unrolling, setUnrolling] = useState(fromSen);
  const trackRef = useRef<ScrollTrack>(createScrollTrack(0));
  const orbRef = useRef<HTMLButtonElement>(null);
  const rollRef = useRef<HTMLDivElement>(null);

  const open = mode === 'expanded';

  useLayoutEffect(() => {
    trackRef.current = createScrollTrack(0);
    setMode('expanded');
  }, [screen]);

  useEffect(() => {
    if (!fromSen) {
      setUnrolling(false);
      return;
    }
    setUnrolling(true);
    const timer = window.setTimeout(() => setUnrolling(false), 400);
    return () => window.clearTimeout(timer);
  }, [fromSen, screen]);

  useEffect(() => {
    if (!open && unrolling) setUnrolling(false);
  }, [open, unrolling]);

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>('.fz-shell');
    if (!scroller) return;

    let frame = 0;
    const handleScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const next = trackScroll(trackRef.current, scroller.scrollTop);
        trackRef.current = next;
        setMode(next.mode);
      });
    };

    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', handleScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [screen]);

  useEffect(() => {
    orbRef.current?.toggleAttribute('inert', open);
    rollRef.current?.toggleAttribute('inert', !open);
  }, [open]);

  function expand() {
    const scroller = document.querySelector<HTMLElement>('.fz-shell');
    const top = scroller?.scrollTop ?? 0;
    trackRef.current = {
      mode: 'expanded',
      lastTop: top,
      anchorTop: top,
    };
    setMode('expanded');
  }

  return (
    <div
      className={`fz-dock${unrolling ? ' fz-dock-from-sen' : ''}`}
      data-mode={mode}
    >
      <button
        ref={orbRef}
        className="fz-orb fz-orb-left"
        type="button"
        data-show={!open}
        aria-label="Buka navigasi"
        aria-expanded={open}
        onClick={expand}
      >
        <span className="fz-orb-icon">
          <Icon name={activeDockIcon(active)} size={22} active />
        </span>
      </button>

      <div
        ref={rollRef}
        className="fz-roll fz-dock-roll"
        data-origin="left"
        data-open={open}
      >
        <div className="fz-roll-bg" aria-hidden="true" />
        <div className="fz-roll-content">
          <NavTabs active={active} onNavigate={onNavigate} onCatat={onCatat} />
        </div>
      </div>
    </div>
  );
}
