import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SenDockEvent, SenDockMode } from '../app/dock-state';
import type { AppRoute } from '../app/router';
import { Icon } from './Icon';
import { NavTabs } from './NavTabs';

export function SenDock({
  dock,
  onEvent,
  onNavigate,
  note,
  children,
}: {
  dock: SenDockMode;
  onEvent: (event: SenDockEvent) => void;
  onNavigate: (route: AppRoute) => void;
  onCatat?: () => void;
  note?: ReactNode;
  children: ReactNode;
}) {
  const navOrbRef = useRef<HTMLButtonElement>(null);
  const chatOrbRef = useRef<HTMLButtonElement>(null);
  const navRollRef = useRef<HTMLDivElement>(null);
  const chatRollRef = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState(true);

  const navOpen = dock === 'nav';
  const chatOpen = dock === 'chat';

  useEffect(() => {
    const timer = window.setTimeout(() => setEntering(false), 420);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (dock !== 'chat' && entering) setEntering(false);
  }, [dock, entering]);

  useEffect(() => {
    navOrbRef.current?.toggleAttribute('inert', navOpen);
    navRollRef.current?.toggleAttribute('inert', !navOpen);
    chatOrbRef.current?.toggleAttribute('inert', chatOpen);
    chatRollRef.current?.toggleAttribute('inert', !chatOpen);
  }, [navOpen, chatOpen]);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onEvent('escape');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navOpen, onEvent]);

  return (
    <div
      className={`fz-sen-dock-wrap${entering ? ' fz-sen-dock-entering' : ''}`}
      data-dock={dock}
    >
      {note && <div className="fz-sen-note-row">{note}</div>}
      <div className="fz-sen-row">
        <button
          ref={navOrbRef}
          className="fz-orb fz-orb-left fz-sen-nav-orb"
          type="button"
          data-show={chatOpen}
          aria-label="Buka navigasi"
          aria-expanded={navOpen}
          onClick={() => onEvent('tap-nav')}
        >
          <span className="fz-orb-icon">
            <Icon name="chat" size={22} active />
          </span>
        </button>

        <div
          ref={navRollRef}
          className="fz-roll fz-sen-nav-roll"
          data-origin="left"
          data-open={navOpen}
        >
          <div className="fz-roll-bg" aria-hidden="true" />
          <div className="fz-roll-content">
            <NavTabs
              active="sen"
              showCatat={false}
              onNavigate={(route) => {
                onEvent('select-tab');
                onNavigate(route);
              }}
            />
          </div>
        </div>

        <div
          ref={chatRollRef}
          className="fz-roll fz-sen-chat-roll"
          data-origin="right"
          data-open={chatOpen}
        >
          <div className="fz-roll-bg fz-roll-bg-chat" aria-hidden="true" />
          <div className="fz-roll-content fz-sen-chat-content">
            {children}
          </div>
        </div>

        <button
          ref={chatOrbRef}
          className="fz-orb fz-orb-right fz-sen-chat-orb"
          type="button"
          data-show={navOpen}
          aria-label="Buka kolom pesan"
          aria-expanded={chatOpen}
          onClick={() => onEvent('tap-chat')}
        >
          <span className="fz-orb-icon">
            <Icon name="send" size={18} />
          </span>
        </button>
      </div>
    </div>
  );
}
