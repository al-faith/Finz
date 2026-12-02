import type { FinanceRepositoryMode, FinanceSnapshot } from '../data/repository';
import { getInitials } from '../design/format';
import { Avatar } from '../components/ui';
import { Icon } from '../components/Icon';
import type { AppRoute } from '../app/router';

export function SettingsScreen({
  data,
  mode,
  theme,
  onThemeChange,
  onNavigate,
}: {
  data: FinanceSnapshot;
  mode: FinanceRepositoryMode;
  theme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <div className="fz-screen fz-settings-screen">
      <header className="fz-settings-head">
        <button className="fz-icon-button" type="button" aria-label="Kembali" onClick={() => onNavigate('home')}>
          <Icon name="back" size={20} />
        </button>
        <div>
          <p className="fz-eyebrow">{mode === 'demo' ? 'Mode demo' : 'Mode cloud'}</p>
          <h1 className="fz-display">Pengaturan</h1>
        </div>
      </header>

      <section className="fz-card fz-profile-card">
        <Avatar>{getInitials(data.profile.displayName)}</Avatar>
        <div>
          <strong>{data.profile.displayName}</strong>
          <p className="fz-muted-small">
            {mode === 'demo' ? 'Data demo lokal' : 'Tersambung ke Firebase'}
          </p>
        </div>
      </section>

      <section className="fz-card fz-settings-section">
        <div>
          <p className="fz-eyebrow">Tampilan</p>
          <h2 className="fz-section-title">Tema aplikasi</h2>
        </div>
        <div className="fz-segmented fz-theme-segmented" role="group" aria-label="Tema aplikasi">
          <button type="button" aria-pressed={theme === 'light'} onClick={() => onThemeChange('light')}>Terang</button>
          <button type="button" aria-pressed={theme === 'dark'} onClick={() => onThemeChange('dark')}>Gelap</button>
        </div>
      </section>

      <section className="fz-card fz-settings-section">
        <div>
          <p className="fz-eyebrow">Data</p>
          <h2 className="fz-section-title">Penyimpanan</h2>
        </div>
        <p className="fz-settings-copy">
          {mode === 'demo'
            ? 'Mode demo: datamu belum disimpan di mana pun.'
            : 'Mode cloud: data dibaca langsung dari Firebase.'}
        </p>
        <div className="fz-settings-list">
          <span><Icon name="shield" size={18} /> Keamanan akun</span>
          <span><Icon name="download" size={18} /> Ekspor data</span>
          <span><Icon name="info" size={18} /> Tentang Finz</span>
        </div>
      </section>
    </div>
  );
}
