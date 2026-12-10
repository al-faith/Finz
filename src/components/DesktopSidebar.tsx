import type { AppRoute } from '../app/router';
import type { AccountInfo, FinanceRepositoryMode } from '../data/repository';
import { Icon, type IconName } from './Icon';
import { Avatar } from './ui';
import { Row, Stack } from './layout';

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
  mode,
  account,
  onNavigate,
  onCatat,
  onOpenSettings,
}: {
  active: AppRoute;
  displayName: string;
  initials: string;
  mode: FinanceRepositoryMode;
  account?: AccountInfo;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <Stack as="aside" className="fz-sidebar" gap={6}>
      <Row className="fz-brand" gap={3}>
        <img className="fz-brand-logo" src="/icons/finz-192.png?v=3" alt="Finz" width={40} height={40} />
        <Stack gap={1}><strong>Finz</strong><small>Keuangan pribadi</small></Stack>
      </Row>

      <Stack as="nav" className="fz-sidebar-nav" aria-label="Navigasi desktop" gap={1}>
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
      </Stack>

      <button className="fz-primary-button fz-sidebar-catat" type="button" onClick={onCatat}>
        <Icon name="plus" size={18} />
        Catat transaksi
      </button>

      <Stack className="fz-sidebar-foot" gap={3}>
        <button
          className="fz-profile-button"
          type="button"
          aria-current={active === 'settings' ? 'page' : undefined}
          onClick={onOpenSettings}
        >
          <Avatar>{initials}</Avatar>
          <Stack gap={1}><strong>{displayName}</strong><small>Pengaturan</small></Stack>
          <Icon name="settings" size={18} />
        </button>
        <p className="fz-sidebar-note">
          {mode === 'demo'
            ? 'Mode demo: data tidak disimpan.'
            : account && !account.isAnonymous
              ? `Terhubung: ${account.email ?? 'Akun Google'}`
              : 'Akun tamu: tautkan Google di Pengaturan agar data aman.'}
        </p>
      </Stack>
    </Stack>
  );
}
