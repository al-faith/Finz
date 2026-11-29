import type { AppRoute } from '../app/router';
import { Icon, type IconName } from './Icon';
import { Avatar } from './ui';

const NAV: Array<{ route: AppRoute; label: string; icon: IconName }> = [
  { route: 'home', label: 'Beranda', icon: 'home' },
  { route: 'transactions', label: 'Transaksi', icon: 'receipt' },
  { route: 'sen', label: 'Sen', icon: 'chat' },
  { route: 'savings', label: 'Tabungan', icon: 'target' },
];

export function DesktopSidebar({
  active,
  displayName,
  initials,
  onNavigate,
  onCatat,
  onOpenSettings,
}: {
  active: AppRoute;
  displayName: string;
  initials: string;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <aside className="fz-sidebar">
      <div className="fz-brand">
        <span className="fz-brand-mark">F</span>
        <span><strong>Finz</strong><small>Keuangan pribadi</small></span>
      </div>

      <nav className="fz-sidebar-nav" aria-label="Navigasi desktop">
        {NAV.map((item) => (
          <button
            key={item.route}
            className="fz-sidebar-link"
            type="button"
            aria-current={active === item.route ? 'page' : undefined}
            onClick={() => onNavigate(item.route)}
          >
            <span className="nav-icon-badge">
              <Icon name={item.icon} size={19} active={active === item.route} />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <button className="fz-primary-button fz-sidebar-catat" type="button" onClick={onCatat}>
        <Icon name="plus" size={18} />
        Catat transaksi
      </button>

      <div className="fz-sidebar-foot">
        <button className="fz-profile-button" type="button" onClick={onOpenSettings}>
          <Avatar>{initials}</Avatar>
          <span><strong>{displayName}</strong><small>Buka Pengaturan</small></span>
          <Icon name="chevron-right" size={16} />
        </button>
        <p className="fz-sidebar-note">Mode demo: data belum disimpan.</p>
      </div>
    </aside>
  );
}
