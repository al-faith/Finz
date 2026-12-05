import { Icon, type IconName } from './Icon';
import { Grid } from './layout';
import type { AppRoute } from '../app/router';

const ITEMS: Array<{ route: AppRoute; label: string; icon: IconName }> = [
  { route: 'home', label: 'Beranda', icon: 'home' },
  { route: 'transactions', label: 'Transaksi', icon: 'receipt' },
  { route: 'sen', label: 'Sen', icon: 'chat' },
  { route: 'savings', label: 'Tabungan', icon: 'target' },
];

export function MobileTabBar({
  active,
  onNavigate,
  onCatat,
}: {
  active: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
}) {
  return (
    <Grid as="nav" className="fz-tabbar" gap={1} aria-label="Navigasi utama">
      {ITEMS.slice(0, 2).map((item) => (
        <TabButton key={item.route} item={item} active={active} onNavigate={onNavigate} />
      ))}
      <button className="fz-tab-add" type="button" onClick={onCatat}>
        <span className="fz-tab-add-icon"><Icon name="plus" size={22} /></span>
        <span>Catat</span>
      </button>
      {ITEMS.slice(2).map((item) => (
        <TabButton key={item.route} item={item} active={active} onNavigate={onNavigate} />
      ))}
    </Grid>
  );
}

function TabButton({
  item,
  active,
  onNavigate,
}: {
  item: { route: AppRoute; label: string; icon: IconName };
  active: AppRoute;
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <button
      className="fz-tab-item"
      type="button"
      aria-current={active === item.route ? 'page' : undefined}
      onClick={() => onNavigate(item.route)}
    >
      <span className="nav-icon-badge">
        <Icon name={item.icon} size={20} active={active === item.route} />
      </span>
      <span>{item.label}</span>
    </button>
  );
}
