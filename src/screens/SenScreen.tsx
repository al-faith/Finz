import { useRef } from 'react';
import type { FinanceSnapshot } from '../data/repository';
import { getGreeting, getInitials } from '../design/format';
import { Avatar } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import type { AppRoute } from '../app/router';

const CAPABILITIES: Array<{ id: string; title: string; copy: string; icon: IconName; route?: AppRoute }> = [
  { id: 'catat', title: 'Catat transaksi', copy: 'Catat pengeluaran atau pemasukan.', icon: 'plus' },
  { id: 'tanya', title: 'Tanya keuanganmu', copy: 'Lihat pola dan kebiasaanmu.', icon: 'chart' },
  { id: 'rencana', title: 'Rencana tabungan', copy: 'Hitung setoran dan proyeksi.', icon: 'target', route: 'savings' },
  { id: 'ringkasan', title: 'Ringkasan', copy: 'Rangkuman kondisi keuanganmu.', icon: 'note', route: 'home' },
];

export function SenScreen({
  data,
  onNavigate,
  onCatat,
  onSettings,
}: {
  data: FinanceSnapshot;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onSettings: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const initials = getInitials(data.profile.displayName);

  return (
    <div className="fz-screen fz-sen-screen">
      <header className="fz-sen-header">
        <div className="fz-sen-identity">
          <span className="fz-sen-monogram" aria-hidden="true">S</span>
          <div className="fz-sen-identity-copy">
            <strong>Sen</strong>
            <span className="fz-sen-presence"><i className="fz-sen-presence-dot" /> Belum aktif</span>
          </div>
        </div>
        <Avatar onClick={onSettings}>{initials}</Avatar>
      </header>

      <div className="fz-sen-status">
        <span className="fz-sen-status-dot" />
        <p>Sen belum aktif. Pesanmu tidak dikirim ke AI.</p>
        <button className="fz-sen-status-action" type="button" onClick={onCatat}>Catat manual</button>
      </div>

      <div className="fz-sen-messages">
        <section className="fz-sen-empty">
          <div className="fz-sen-intro">
            <p className="fz-eyebrow">{getGreeting()}</p>
            <h1 className="fz-display">Halo, {data.profile.displayName}.</h1>
            <p className="fz-sen-lede">Pilih salah satu untuk mulai mencatat atau melihat keuanganmu.</p>
          </div>

          <div className="fz-capability-grid">
            {CAPABILITIES.map((item) => (
              <button
                key={item.id}
                className="fz-capability-card"
                type="button"
                onClick={() => {
                  if (item.id === 'catat') {
                    onCatat();
                    return;
                  }
                  if (item.id === 'tanya') {
                    inputRef.current?.focus();
                    return;
                  }
                  if (item.route) {
                    onNavigate(item.route);
                  }
                }}
              >
                <span className="fz-capability-icon"><Icon name={item.icon} size={16} /></span>
                <span className="fz-capability-copy">
                  <strong>{item.title}</strong>
                  <small>{item.copy}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="fz-sen-dock">
        <form
          className="fz-sen-composer"
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <div className="fz-composer-box">
            <input ref={inputRef} aria-label="Pesan untuk Sen" placeholder="Tulis pesan untuk Sen..." />
            <button className="fz-send-button" type="submit" aria-label="Kirim pesan">
              <Icon name="send" size={20} />
            </button>
          </div>
          <p className="fz-composer-note">Sen hanya membahas keuangan. Data yang dikirim ke AI bisa dipakai Google untuk perbaikan produk.</p>
        </form>
      </div>
    </div>
  );
}
