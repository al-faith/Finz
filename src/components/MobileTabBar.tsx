import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

import { Icon, type IconName } from './Icon';
import type { AppRoute } from '../app/router';
import { clampNavDx, pillOffset } from '../app/nav-motion';
import {
  NAV_AUTO_COLLAPSE_MS,
  nextNavState,
  type NavState,
} from '../app/nav-state';

const ITEMS: Array<{ route: AppRoute; label: string; icon: IconName }> = [
  { route: 'home', label: 'Beranda', icon: 'home' },
  { route: 'transactions', label: 'Transaksi', icon: 'receipt' },
  { route: 'sen', label: 'Sen', icon: 'chat' },
  { route: 'savings', label: 'Tabungan', icon: 'target' },
];

const ACTIVE_INDEX: Partial<Record<AppRoute, number>> = {
  home: 0,
  transactions: 1,
  sen: 3,
  savings: 4,
};

export function MobileTabBar({
  screen,
  active,
  keyboardOpen = false,
  variant = 'overlay',
  onNavigate,
  onCatat,
  children,
}: {
  screen: AppRoute;
  active: AppRoute;
  keyboardOpen?: boolean;
  variant?: 'overlay' | 'sen';
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  children?: ReactNode;
}) {
  const [state, setState] = useState<NavState>(screen === 'sen' ? 'collapsed' : 'expanded');
  const [interaction, setInteraction] = useState(0);
  const [itemWidth, setItemWidth] = useState(0);
  const stateRef = useRef(state);
  const previousState = useRef(state);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstTabRef = useRef<HTMLButtonElement>(null);
  const triggerLayerRef = useRef<HTMLDivElement>(null);
  const capsuleLayerRef = useRef<HTMLDivElement>(null);

  stateRef.current = state;
  const expanded = state === 'expanded';
  const activeIndex = ACTIVE_INDEX[active] ?? 0;
  const pillVisible = active !== 'settings' && itemWidth > 0;

  function measureDx() {
    const layer = capsuleLayerRef.current;
    const capsule = layer?.querySelector<HTMLElement>('.fz-nav-capsule');
    const trigger = triggerRef.current;
    if (!layer || !capsule || !trigger) return;
    const dx = clampNavDx(trigger.getBoundingClientRect().left - capsule.getBoundingClientRect().left);
    layer.style.setProperty('--nav-dx', `${dx}px`);
  }

  function changeState(next: NavState) {
    if (next === stateRef.current) return;
    if (next === 'collapsed') measureDx();
    stateRef.current = next;
    setState(next);
  }

  useLayoutEffect(() => {
    const measure = () => {
      const width = firstTabRef.current?.getBoundingClientRect().width ?? 0;
      if (width > 0) setItemWidth(width);
    };
    measure();
    const target = firstTabRef.current;
    const observer = target ? new ResizeObserver(measure) : null;
    if (target && observer) observer.observe(target);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    setState(screen === 'sen' ? 'collapsed' : 'expanded');
  }, [screen]);

  useEffect(() => {
    if (screen === 'sen' && keyboardOpen) {
      changeState(nextNavState(stateRef.current, { screen, keyboardOpen: true }));
    }
  }, [keyboardOpen, screen]);

  useEffect(() => {
    triggerLayerRef.current?.toggleAttribute('inert', expanded);
    capsuleLayerRef.current?.toggleAttribute('inert', !expanded);
  }, [expanded]);

  useEffect(() => {
    const previous = previousState.current;
    previousState.current = state;
    if (previous === state) return;
    if (state === 'expanded') {
      window.requestAnimationFrame(() => firstTabRef.current?.focus());
      return;
    }
    if (capsuleLayerRef.current?.contains(document.activeElement)) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, [state]);

  useEffect(() => {
    if (screen !== 'sen' || state !== 'expanded') return;
    const timer = window.setTimeout(() => {
      const next = nextNavState(stateRef.current, { screen, elapsed: NAV_AUTO_COLLAPSE_MS });
      changeState(next);
    }, NAV_AUTO_COLLAPSE_MS);
    return () => window.clearTimeout(timer);
  }, [screen, state, interaction]);

  useEffect(() => {
    if (screen === 'sen') return;
    const scroller = document.querySelector<HTMLElement>('.fz-shell');
    if (!scroller) return;

    let lastTop = scroller.scrollTop;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const top = scroller.scrollTop;
        const delta = top - lastTop;
        lastTop = top;
        changeState(nextNavState(stateRef.current, {
          screen,
          scrollDelta: delta,
          atTop: top <= 0,
        }));
      });
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [screen]);

  const expand = () => {
    changeState(nextNavState(stateRef.current, { screen, tapped: true }));
  };

  const collapse = () => changeState('collapsed');

  const select = (route: AppRoute) => {
    if (screen === 'sen') {
      changeState(nextNavState(stateRef.current, { screen, tabSelected: true }));
    }
    onNavigate(route);
  };

  const openCatat = () => {
    if (screen === 'sen') {
      changeState(nextNavState(stateRef.current, { screen, tabSelected: true }));
    }
    onCatat();
  };

  const noteInteraction = () => setInteraction((count) => count + 1);

  const activeItem = ITEMS.find((item) => item.route === active)
    ?? (active === 'settings' ? { route: 'settings' as const, label: 'Pengaturan', icon: 'settings' as const } : ITEMS[0]);

  const trigger = (
    <button
      ref={triggerRef}
      className="fz-nav-trigger"
      type="button"
      aria-label="Buka navigasi"
      aria-expanded={expanded}
      onClick={expand}
    >
      <span className="fz-nav-trigger-icon">
        <Icon name={activeItem.icon} size={22} active />
      </span>
    </button>
  );

  const capsule = (
    <nav
      className="fz-nav-capsule"
      aria-label="Navigasi utama"
      onPointerDown={noteInteraction}
      onKeyDown={noteInteraction}
      onFocusCapture={noteInteraction}
    >
      {pillVisible && (
        <span
          className="fz-nav-pill"
          aria-hidden="true"
          style={{
            width: `${itemWidth}px`,
            transform: `translateX(${pillOffset(activeIndex, itemWidth)}px)`,
          }}
        />
      )}
      {ITEMS.slice(0, 2).map((item) => (
        <NavTab
          key={item.route}
          item={item}
          active={active}
          onSelect={select}
          firstRef={firstTabRef}
        />
      ))}
      <button className="fz-tab-add fz-nav-catat" type="button" onClick={openCatat}>
        <span className="fz-tab-add-icon"><Icon name="plus" size={22} /></span>
        <span className="fz-tab-label">Catat</span>
      </button>
      {ITEMS.slice(2).map((item) => (
        <NavTab
          key={item.route}
          item={item}
          active={active}
          onSelect={select}
          firstRef={firstTabRef}
        />
      ))}
    </nav>
  );

  const navKeyDown = (event: { key: string }) => {
    if (event.key === 'Escape') collapse();
  };

  if (variant === 'sen') {
    return (
      <div className="fz-mobile-nav fz-mobile-nav-sen" data-state={state} onKeyDown={navKeyDown}>
        <div className="fz-nav-dismiss" aria-hidden="true" onClick={collapse} />
        <div className="fz-nav-sen-row">
          <div ref={triggerLayerRef} className="fz-nav-trigger-layer">{trigger}</div>
          <div className="fz-nav-composer-layer">{children}</div>
          <div ref={capsuleLayerRef} className="fz-nav-capsule-layer">{capsule}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="fz-mobile-nav fz-mobile-nav-overlay" data-state={state} onKeyDown={navKeyDown}>
      <div className="fz-nav-dismiss" aria-hidden="true" onClick={collapse} />
      <div ref={triggerLayerRef} className="fz-nav-trigger-layer">{trigger}</div>
      <div ref={capsuleLayerRef} className="fz-nav-capsule-layer">{capsule}</div>
    </div>
  );
}

function NavTab({
  item,
  active,
  onSelect,
  firstRef,
}: {
  item: { route: AppRoute; label: string; icon: IconName };
  active: AppRoute;
  onSelect: (route: AppRoute) => void;
  firstRef: RefObject<HTMLButtonElement | null>;
}) {
  const current = active === item.route;
  return (
    <button
      ref={item.route === ITEMS[0].route ? firstRef : undefined}
      className="fz-tab-item"
      type="button"
      aria-current={current ? 'page' : undefined}
      onClick={() => onSelect(item.route)}
    >
      <span className="nav-icon-badge">
        <Icon name={item.icon} size={22} active={current} />
      </span>
      <span className="fz-tab-label">{item.label}</span>
    </button>
  );
}
