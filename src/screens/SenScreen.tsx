import { useRef } from 'react';
import type { FinanceSnapshot } from '../data/repository';
import { getGreeting, getInitials } from '../design/format';
import { Avatar } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { MobileTabBar } from '../components/MobileTabBar';
import { Grid, Row, Stack } from '../components/layout';
import type { AppRoute } from '../app/router';

const CAPABILITIES: Array<{ id: string; title: string; copy: string; icon: IconName; route?: AppRoute }> = [
  { id: 'catat', title: 'Catat transaksi', copy: 'Catat pengeluaran atau pemasukan.', icon: 'plus' },
  { id: 'tanya', title: 'Tanya keuanganmu', copy: 'Lihat pola dan kebiasaanmu.', icon: 'chart' },
  { id: 'rencana', title: 'Rencana tabungan', copy: 'Hitung setoran dan proyeksi.', icon: 'target', route: 'savings' },
  { id: 'ringkasan', title: 'Ringkasan', copy: 'Rangkuman kondisi keuanganmu.', icon: 'note', route: 'home' },
];

export function SenScreen({
  data,
  keyboardOpen,
  onNavigate,
  onCatat,
  onSettings,
}: {
  data: FinanceSnapshot;
  keyboardOpen: boolean;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onSettings: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const initials = getInitials(data.profile.displayName);

  return (
    <Stack className="fz-screen fz-sen-screen">
      <Row as="header" className="fz-sen-header" justify="space-between" gap={4}>
        <Row className="fz-sen-identity" gap={2}>
          <span className="fz-sen-monogram" aria-hidden="true">S</span>
          <Stack className="fz-sen-identity-copy" gap={1}>
            <strong>Sen</strong>
            <span className="fz-sen-presence"><i className="fz-sen-presence-dot" /> Belum aktif</span>
          </Stack>
        </Row>
        <Avatar onClick={onSettings}>{initials}</Avatar>
      </Row>

      <Row className="fz-sen-status" gap={2}>
        <span className="fz-sen-status-dot" />
        <p>Sen belum aktif. Pesanmu tidak dikirim ke AI.</p>
        <button className="fz-sen-status-action" type="button" onClick={onCatat}>Catat manual</button>
      </Row>

      <Stack className="fz-sen-messages">
        <Stack as="section" className="fz-sen-empty" gap={6}>
          <Stack className="fz-sen-intro" gap={2}>
            <p className="fz-eyebrow">{getGreeting()}</p>
            <h1 className="fz-display">Halo, {data.profile.displayName}.</h1>
            <p className="fz-sen-lede">Pilih salah satu untuk mulai mencatat atau melihat keuanganmu.</p>
          </Stack>

          <Grid className="fz-capability-grid" gap={3}>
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
                <Stack className="fz-capability-copy" gap={1}>
                  <strong>{item.title}</strong>
                  <small>{item.copy}</small>
                </Stack>
              </button>
            ))}
          </Grid>
        </Stack>
      </Stack>

      <Stack className="fz-sen-dock">
        <MobileTabBar
          variant="sen"
          screen="sen"
          active="sen"
          keyboardOpen={keyboardOpen}
          onNavigate={onNavigate}
          onCatat={onCatat}
        >
          <Stack
            as="form"
            className="fz-sen-composer"
            gap={2}
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <Row className="fz-composer-box" gap={2}>
              <input ref={inputRef} aria-label="Pesan untuk Sen" placeholder="Tulis pesan untuk Sen..." />
              <button className="fz-send-button" type="submit" aria-label="Kirim pesan">
                <Icon name="send" size={20} />
              </button>
            </Row>
            <p className="fz-composer-note">Sen hanya membahas keuangan. Data yang dikirim ke AI bisa dipakai Google untuk perbaikan produk.</p>
          </Stack>
        </MobileTabBar>
      </Stack>
    </Stack>
  );
}
