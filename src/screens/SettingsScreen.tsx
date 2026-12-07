import { useState } from 'react';

import type { AppRoute } from '../app/router';
import type { MotionPreference } from '../app/motion-preference';
import type { ThemePreference } from '../app/theme-preference';
import { Icon } from '../components/Icon';
import { Row, Stack } from '../components/layout';
import { Sheet } from '../components/Sheet';
import { Avatar } from '../components/ui';
import type { ExportData, FinanceRepositoryMode, FinanceSnapshot, RecomputeResult } from '../data/repository';
import { localDateString } from '../design/dates';
import { getInitials } from '../design/format';
import {
  transactionCsv,
  type ExportNamedDoc,
  type ExportTransactionLike,
} from '../domain/export';
import pkg from '../../package.json';

const APP_VERSION = pkg.version;

function dataNotice(onNotify: (message: string) => void) {
  onNotify('Mode demo: data tidak disimpan.');
}

function downloadFile(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SettingsScreen({
  data,
  mode,
  theme,
  motion,
  onThemeChange,
  onMotionChange,
  onSaveName,
  onRecompute,
  onExport,
  onWipe,
  onNotify,
  onNavigate,
}: {
  data: FinanceSnapshot;
  mode: FinanceRepositoryMode;
  theme: ThemePreference;
  motion: MotionPreference;
  onThemeChange: (theme: ThemePreference) => void;
  onMotionChange: (motion: MotionPreference) => void;
  onSaveName: (name: string) => void;
  onRecompute?: () => Promise<RecomputeResult>;
  onExport?: () => Promise<ExportData>;
  onWipe?: () => void;
  onNotify: (message: string) => void;
  onNavigate: (route: AppRoute) => void;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [recomputeOpen, setRecomputeOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  function runDataAction(action?: () => void) {
    if (mode === 'demo') {
      dataNotice(onNotify);
      return;
    }
    action?.();
  }

  function openExport() {
    if (mode === 'demo') {
      dataNotice(onNotify);
      return;
    }
    if (onExport) setExportOpen(true);
  }

  return (
    <Stack className="fz-screen fz-settings-screen">
      <Row className="fz-settings-head" gap={3}>
        <button className="fz-icon-button" type="button" aria-label="Kembali" onClick={() => onNavigate('home')}>
          <Icon name="back" size={20} />
        </button>
        <Stack gap={1}>
          <p className="fz-eyebrow">Akun</p>
          <h1 className="fz-display">Pengaturan</h1>
        </Stack>
      </Row>

      <Stack as="section" className="fz-card fz-settings-section" gap={3}>
        <p className="fz-eyebrow">Profil</p>
        <button className="fz-profile-card fz-profile-button" type="button" onClick={() => setProfileOpen(true)}>
          <Avatar>{getInitials(data.profile.displayName)}</Avatar>
          <Stack className="fz-settings-row-copy" gap={1}>
            <strong>{data.profile.displayName}</strong>
            <span className="fz-muted-small">Akun tamu</span>
          </Stack>
          <Icon name="chevron-right" size={18} />
        </button>
        <p className="fz-settings-copy">
          Akun tamu terikat ke browser ini. Kalau data situs dihapus, akun ini hilang.{' '}
          <button className="fz-inline-link" type="button" onClick={openExport}>
            Ekspor datamu
          </button>{' '}
          secara berkala.
        </p>
      </Stack>

      <Stack as="section" className="fz-card fz-settings-section" gap={3}>
        <Stack gap={1}>
          <p className="fz-eyebrow">Tampilan</p>
          <h2 className="fz-section-title">Tema aplikasi</h2>
        </Stack>
        <Row className="fz-segmented fz-theme-segmented" gap={1} role="group" aria-label="Tema aplikasi">
          <button type="button" aria-pressed={theme === 'light'} onClick={() => onThemeChange('light')}>Terang</button>
          <button type="button" aria-pressed={theme === 'dark'} onClick={() => onThemeChange('dark')}>Gelap</button>
          <button type="button" aria-pressed={theme === 'system'} onClick={() => onThemeChange('system')}>Ikuti perangkat</button>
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

      <Stack as="section" className="fz-card fz-settings-section" gap={3}>
        <Stack gap={1}>
          <p className="fz-eyebrow">Data</p>
          <h2 className="fz-section-title">Datamu</h2>
        </Stack>
        <Stack className="fz-settings-rows">
          <button
            className="fz-settings-row"
            type="button"
            onClick={() => {
              if (mode === 'demo') {
                dataNotice(onNotify);
                return;
              }
              if (onRecompute) setRecomputeOpen(true);
            }}
          >
            <span className="fz-settings-row-icon"><Icon name="chart" size={18} /></span>
            <span className="fz-settings-row-copy">
              <strong>Hitung ulang saldo</strong>
              <small>Periksa saldo dari semua transaksi.</small>
            </span>
            <Icon name="chevron-right" size={18} />
          </button>
          <button className="fz-settings-row" type="button" onClick={openExport}>
            <span className="fz-settings-row-icon"><Icon name="download" size={18} /></span>
            <span className="fz-settings-row-copy">
              <strong>Ekspor data</strong>
              <small>Unduh berkas JSON dan CSV.</small>
            </span>
            <Icon name="chevron-right" size={18} />
          </button>
          <button className="fz-settings-row fz-settings-row-danger" type="button" onClick={() => runDataAction(onWipe)}>
            <span className="fz-settings-row-icon"><Icon name="trash" size={18} /></span>
            <span className="fz-settings-row-copy">
              <strong>Hapus semua data</strong>
              <small>Hapus seluruh data akun ini.</small>
            </span>
            <Icon name="chevron-right" size={18} />
          </button>
        </Stack>
      </Stack>

      <Stack as="section" className="fz-card fz-settings-section" gap={2}>
        <Stack gap={1}>
          <p className="fz-eyebrow">Sen</p>
          <h2 className="fz-section-title">Sen belum aktif</h2>
        </Stack>
        <p className="fz-settings-copy">
          Foto dan percakapan akan dikirim ke Google (paket gratis dapat dipakai untuk perbaikan produk) saat Sen aktif.
        </p>
      </Stack>

      <Stack as="section" className="fz-card fz-settings-section" gap={2}>
        <Stack gap={1}>
          <p className="fz-eyebrow">Tentang</p>
          <h2 className="fz-section-title">Finz versi {APP_VERSION}</h2>
        </Stack>
        <p className="fz-settings-copy">
          Data tersimpan di akun Firebase milikmu; Sen belum mengirim apa pun.
        </p>
      </Stack>

      {profileOpen && (
        <ProfileSheet
          currentName={data.profile.displayName}
          onClose={() => setProfileOpen(false)}
          onSave={(name) => {
            setProfileOpen(false);
            onSaveName(name);
          }}
        />
      )}

      {recomputeOpen && onRecompute && (
        <RecomputeSheet
          manyTransactions={data.transactions.length >= 200}
          onClose={() => setRecomputeOpen(false)}
          onRun={onRecompute}
          onNotify={onNotify}
        />
      )}

      {exportOpen && onExport && (
        <ExportSheet
          onClose={() => setExportOpen(false)}
          onRun={onExport}
          onNotify={onNotify}
        />
      )}
    </Stack>
  );
}

function ExportSheet({
  onClose,
  onRun,
  onNotify,
}: {
  onClose: () => void;
  onRun: () => Promise<ExportData>;
  onNotify: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function run(close: (after?: () => void) => void) {
    setBusy(true);
    setNotice('');
    try {
      const data = await onRun();
      const date = localDateString();
      downloadFile(
        `finz-ekspor-${date}.json`,
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
      );
      const csv = transactionCsv(
        data.transactions as ExportTransactionLike[],
        data.wallets as ExportNamedDoc[],
        data.categories as ExportNamedDoc[],
      );
      downloadFile(
        `finz-transaksi-${date}.csv`,
        new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }),
      );
      close(() => onNotify('Data berhasil diekspor.'));
    } catch {
      setBusy(false);
      setNotice('Data belum bisa diekspor. Coba lagi.');
    }
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-export-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Data</p>
              <h2 className="fz-display" id="fz-export-title">Ekspor data</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body" gap={3}>
            <p className="fz-settings-copy">Berkas ini berisi data keuanganmu. Simpan di tempat yang aman.</p>
            <p className="fz-settings-copy">Dua berkas akan diunduh: JSON lengkap dan CSV transaksi.</p>
            <p className="fz-settings-copy">Tidak dikirim ke mana pun.</p>
            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="button" disabled={busy} onClick={() => void run(close)}>
              {busy ? 'Menyiapkan...' : 'Unduh berkas'}
            </button>
            <button className="fz-secondary-button" type="button" disabled={busy} onClick={() => close()}>Batal</button>
          </Stack>
        </>
      )}
    </Sheet>
  );
}

function RecomputeSheet({
  manyTransactions,
  onClose,
  onRun,
  onNotify,
}: {
  manyTransactions: boolean;
  onClose: () => void;
  onRun: () => Promise<RecomputeResult>;
  onNotify: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function run(close: (after?: () => void) => void) {
    setBusy(true);
    setNotice('');
    try {
      const result = await onRun();
      close(() => onNotify(result.adjusted === 0 ? 'Saldo sudah benar.' : `${result.adjusted} dompet diperbarui.`));
    } catch {
      setBusy(false);
      setNotice('Saldo belum bisa dihitung ulang. Coba lagi.');
    }
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-recompute-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Data</p>
              <h2 className="fz-display" id="fz-recompute-title">Hitung ulang saldo</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body" gap={3}>
            <p className="fz-settings-copy">Saldo semua dompet akan dihitung ulang dari seluruh transaksi aktif.</p>
            {manyTransactions && (
              <p className="fz-form-warning">Akun ini punya banyak transaksi; proses bisa memakan waktu sebentar.</p>
            )}
            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="button" disabled={busy} onClick={() => void run(close)}>
              {busy ? 'Menghitung...' : 'Hitung ulang'}
            </button>
            <button className="fz-secondary-button" type="button" disabled={busy} onClick={() => close()}>Batal</button>
          </Stack>
        </>
      )}
    </Sheet>
  );
}

function ProfileSheet({
  currentName,
  onClose,
  onSave,
}: {
  currentName: string;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(currentName === 'Sahabat' ? '' : currentName);
  const [notice, setNotice] = useState('');

  return (
    <Sheet onClose={onClose} labelledBy="fz-profile-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Profil</p>
              <h2 className="fz-display" id="fz-profile-title">Ubah nama panggilan</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body fz-form" gap={3}>
            <label className="fz-field">
              <span>Nama panggilan</span>
              <input
                value={name}
                maxLength={40}
                onChange={(event) => {
                  setName(event.target.value);
                  setNotice('');
                }}
                placeholder="Misalnya Sahabat"
                aria-label="Nama panggilan"
                autoFocus
              />
            </label>
            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button
              className="fz-primary-button"
              type="button"
              onClick={() => {
                const trimmed = name.trim();
                if (!trimmed) {
                  setNotice('Nama panggilan wajib diisi.');
                  return;
                }
                close(() => onSave(trimmed));
              }}
            >
              Simpan nama
            </button>
          </Stack>
        </>
      )}
    </Sheet>
  );
}
