import type { CSSProperties } from 'react';
import { navIndex } from '../app/nav-motion';
import type { AppRoute } from '../app/router';
import { Icon, type IconName } from './Icon';

export const DOCK_ITEMS: Array<{ route: AppRoute; label: string; icon: IconName }> = [
  { route: 'home', label: 'Beranda', icon: 'home' },
  { route: 'transactions', label: 'Transaksi', icon: 'receipt' },
  { route: 'sen', label: 'Sen', icon: 'chat' },
  { route: 'savings', label: 'Tabungan', icon: 'target' },
];

export function activeDockIcon(route: AppRoute): IconName {
  if (route === 'settings') return 'settings';
  return DOCK_ITEMS.find((item) => item.route === route)?.icon ?? 'home';
}

export function NavTabs({
  active,
  onNavigate,
  onCatat,
  showCatat = true,
}: {
  active: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onCatat?: () => void;
  showCatat?: boolean;
}) {
  const activeIndex = showCatat
    ? navIndex(active)
    : (() => {
        const index = DOCK_ITEMS.findIndex((item) => item.route === active);
        return index >= 0 ? index : null;
      })();

  return (
    <nav
      className="fz-dock-tabs"
      data-slots={showCatat ? '5' : '4'}
      aria-label="Navigasi utama"
      style={{ '--dock-index': activeIndex ?? 0 } as CSSProperties}
    >
      {activeIndex !== null && <span className="fz-dock-pill" aria-hidden="true" />}
      {DOCK_ITEMS.slice(0, 2).map((item) => (
        <DockTab
          key={item.route}
          item={item}
          active={active === item.route}
          onSelect={() => onNavigate(item.route)}
        />
      ))}
      {showCatat && onCatat && (
        <button
          className="fz-dock-catat"
          type="button"
          aria-label="Catat transaksi"
          onClick={onCatat}
        >
          <span className="fz-dock-catat-icon">
            <Icon name="plus" size={22} />
          </span>
        </button>
      )}
      {DOCK_ITEMS.slice(2).map((item) => (
        <DockTab
          key={item.route}
          item={item}
          active={active === item.route}
          onSelect={() => onNavigate(item.route)}
        />
      ))}
    </nav>
  );
}

function DockTab({
  item,
  active,
  onSelect,
}: {
  item: { route: AppRoute; label: string; icon: IconName };
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      className="fz-dock-tab"
      type="button"
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      onClick={onSelect}
    >
      <Icon name={item.icon} size={22} active={active} />
    </button>
  );
}
