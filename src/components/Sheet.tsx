import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { popSheetChrome, pushSheetChrome } from '../app/theme-chrome';

export type SheetClose = (after?: () => void) => void;

const openSheets: Array<() => void> = [];
const CLOSE_FALLBACK_MS = 400;

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function Sheet({
  onClose,
  children,
  labelledBy,
  label,
  panelClassName = '',
  elevated = false,
}: {
  onClose: () => void;
  children: ReactNode | ((close: SheetClose) => ReactNode);
  labelledBy?: string;
  label?: string;
  panelClassName?: string;
  elevated?: boolean;
}) {
  const [phase, setPhase] = useState<'closed' | 'open'>('closed');
  const panelRef = useRef<HTMLElement>(null);
  const openerRef = useRef<Element | null>(null);
  const closeRef = useRef(onClose);
  const afterRef = useRef<(() => void) | null>(null);
  const closingRef = useRef(false);
  const finishedRef = useRef(false);
  const fallbackRef = useRef<number | null>(null);
  const chromePushedRef = useRef(false);

  closeRef.current = onClose;

  const releaseChrome = useCallback(() => {
    if (!chromePushedRef.current) return;
    chromePushedRef.current = false;
    popSheetChrome();
  }, []);

  const finish = useCallback(() => {
    if (!closingRef.current || finishedRef.current) return;
    finishedRef.current = true;
    releaseChrome();
    if (fallbackRef.current) window.clearTimeout(fallbackRef.current);
    const after = afterRef.current;
    afterRef.current = null;
    try {
      after?.();
    } finally {
      closeRef.current();
    }
  }, [releaseChrome]);

  const close = useCallback<SheetClose>((after) => {
    if (closingRef.current) return;
    closingRef.current = true;
    afterRef.current = after ?? null;
    releaseChrome();
    setPhase('closed');
    fallbackRef.current = window.setTimeout(finish, CLOSE_FALLBACK_MS);
  }, [finish, releaseChrome]);

  useEffect(() => {
    chromePushedRef.current = true;
    pushSheetChrome();
    const frame = window.requestAnimationFrame(() => setPhase('open'));
    return () => {
      window.cancelAnimationFrame(frame);
      releaseChrome();
    };
  }, [releaseChrome]);

  useEffect(() => {
    openerRef.current = document.activeElement;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    return () => {
      const opener = openerRef.current;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const target = close;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || openSheets.at(-1) !== target) return;
      event.preventDefault();
      event.stopPropagation();
      target();
    };
    openSheets.push(target);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      const index = openSheets.lastIndexOf(target);
      if (index >= 0) openSheets.splice(index, 1);
    };
  }, [close]);

  useEffect(() => () => {
    if (fallbackRef.current) window.clearTimeout(fallbackRef.current);
  }, []);

  function trapFocus(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((item) => item.offsetParent !== null || item === document.activeElement);
    if (items.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = items[0];
    const last = items.at(-1) ?? first;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const content = (
    <div
      className={`fz-sheet-layer${elevated ? ' fz-sheet-layer-elevated' : ''}`}
      data-state={phase}
      role="presentation"
    >
      <button
        className="fz-sheet-backdrop"
        type="button"
        tabIndex={-1}
        aria-label="Tutup"
        onClick={() => close()}
      />
      <section
        ref={panelRef}
        className={`fz-stack fz-sheet ${panelClassName}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={label}
        tabIndex={-1}
        onKeyDown={trapFocus}
        onTransitionEnd={(event) => {
          if (event.target === panelRef.current && event.propertyName === 'transform') finish();
        }}
      >
        {typeof children === 'function' ? children(close) : children}
      </section>
    </div>
  );

  const portalRoot = typeof document !== 'undefined'
    ? document.querySelector('.fz-app') ?? document.body
    : null;
  return portalRoot ? createPortal(content, portalRoot) : content;
}
