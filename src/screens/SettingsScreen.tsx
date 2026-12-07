import type { FinanceRepositoryMode, FinanceSnapshot } from '../data/repository';
import { getInitials } from '../design/format';
import { Avatar } from '../components/ui';
import { Icon } from '../components/Icon';
import { Row, Stack } from '../components/layout';
import type { AppRoute } from '../app/router';
import type { MotionPreference } from '../app/motion-preference';

export function SettingsScreen({
  data,
  mode,
  theme,
  motion,
  onThemeChange,
  onMotionChange,
  onNavigate,
}: {
  data: FinanceSnapshot;
  mode: FinanceRepositoryMode;
  theme: 'light' | 'dark';
  motion: MotionPreference;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onMotionChange: (motion: MotionPreference) => void;
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <Stack className="fz-screen fz-settings-screen">
      <Row className="fz-settings-head" gap={3}>
        <button className="fz-icon-button" type="button" aria-label="Kembali" onClick={() => onNavigate('home')}>
          <Icon name="back" size={20} />
        </button>
        <Stack gap={1}>
          <p className="fz-eyebrow">{mode === 'demo' ? 'Mode demo' : 'Mode cloud'}</p>
          <h1 className="fz-display">Pengaturan</h1>
        </Stack>
      </Row>

      <Row as="section" className="fz-card fz-profile-card" gap={3}>
        <Avatar>{getInitials(data.profile.displayName)}</Avatar>
        <Stack gap={1}>
          <strong>{data.profile.displayName}</strong>
          <p className="fz-muted-small">
            {mode === 'demo' ? 'Data demo lokal' : 'Tersambung ke Firebase'}
          </p>
        </Stack>
      </Row>

      <Stack as="section" className="fz-card fz-settings-section">
        <Stack gap={1}>
          <p className="fz-eyebrow">Tampilan</p>
          <h2 className="fz-section-title">Tema aplikasi</h2>
        </Stack>
        <Row className="fz-segmented fz-theme-segmented" gap={1} role="group" aria-label="Tema aplikasi">
          <button type="button" aria-pressed={theme === 'light'} onClick={() => onThemeChange('light')}>Terang</button>
          <button type="button" aria-pressed={theme === 'dark'} onClick={() => onThemeChange('dark')}>Gelap</button>
        </Row>
        <Stack gap={1}>
          <h2 className="fz-section-title">Animasi</h2>
          <Row className="fz-segmented fz-motion-segmented" gap={1} role="group" aria-label="Animasi">
            <button type="button" aria-pressed={motion === 'system'} onClick={() => onMotionChange('system')}>
              Ikuti perangkat
            </button>
            <button type="button" aria-pressed={motion === 'on'} onClick={() => onMotionChange('on')}>
              Nyala
            </button>
            <button type="button" aria-pressed={motion === 'reduce'} onClick={() => onMotionChange('reduce')}>
              Kurangi
            </button>
          </Row>
          {motion === 'system' && (
            <p className="fz-settings-copy">Ikuti perangkat mengikuti pengaturan animasi sistemmu.</p>
          )}
        </Stack>
      </Stack>

      <Stack as="section" className="fz-card fz-settings-section">
        <Stack gap={1}>
          <p className="fz-eyebrow">Data</p>
          <h2 className="fz-section-title">Penyimpanan</h2>
        </Stack>
        <p className="fz-settings-copy">
          {mode === 'demo'
            ? 'Mode demo: datamu belum disimpan di mana pun.'
            : 'Mode cloud: data dibaca langsung dari Firebase.'}
        </p>
        <Stack className="fz-settings-list">
          <span><Icon name="shield" size={18} /> Keamanan akun</span>
          <span><Icon name="download" size={18} /> Ekspor data</span>
          <span><Icon name="info" size={18} /> Tentang Finz</span>
        </Stack>
      </Stack>
    </Stack>
  );
}
