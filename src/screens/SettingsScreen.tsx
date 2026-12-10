import { useState, type CSSProperties } from 'react';

import { isSenConfigured } from '../ai/worker-client';
import type { AppRoute } from '../app/router';
import type { ThemePreference } from '../app/theme-preference';
import { Icon } from '../components/Icon';
import { Grid, Row, Stack } from '../components/layout';
import { PageHeader } from '../components/PageHeader';
import { Sheet } from '../components/Sheet';
import { Avatar } from '../components/ui';
import type {
  AccountInfo,
  ExportData,
  FinanceRepositoryMode,
  FinanceSnapshot,
  GoogleLinkResult,
  RecomputeResult,
  WipeOptions,
  WipeProgress,
  WipeResult,
} from '../data/repository';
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
  account,
  theme,
  onThemeChange,
  onSaveName,
  onLinkGoogle,
  onSignInGoogle,
  onSignOut,
  onManageWallets,
  onManageBudgets,
  onManageCategories,
  onClearChatLogs,
  onRecompute,
  onExport,
  onWipe,
  onNotify,
  onNavigate,
}: {
  data: FinanceSnapshot;
  mode: FinanceRepositoryMode;
  account?: AccountInfo;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  onSaveName: (name: string) => void;
  onLinkGoogle?: () => Promise<GoogleLinkResult>;
  onSignInGoogle?: (usePendingCredential?: boolean) => Promise<void>;
  onSignOut?: () => Promise<void>;
  onManageWallets: () => void;
  onManageBudgets: () => void;
  onManageCategories: () => void;
  onClearChatLogs?: () => Promise<void>;
  onRecompute?: () => Promise<RecomputeResult>;
  onExport?: () => Promise<ExportData>;
  onWipe?: (options?: WipeOptions) => Promise<WipeResult>;
  onNotify: (message: string) => void;
  onNavigate: (route: AppRoute) => void;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [recomputeOpen, setRecomputeOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [switchPrompt, setSwitchPrompt] = useState<{ usePending: boolean; reason: string } | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const isGoogleLinked = Boolean(account && !account.isAnonymous);
  const hasGuestData = data.wallets.length > 0 || data.transactions.length > 0 || data.savingsGoals.length > 0;

  async function handleLinkGoogle() {
    if (mode === 'demo' || !onLinkGoogle) {
      onNotify('Mode demo: masuk dengan Google tersedia saat terhubung ke Firebase.');
      return;
    }
    setAuthBusy(true);
    try {
      const outcome = await onLinkGoogle();
      if (outcome.kind === 'linked') {
        onNotify('Akun Google berhasil ditautkan.');
        window.setTimeout(() => window.location.reload(), 650);
      } else {
        setSwitchPrompt({ usePending: true, reason: outcome.message });
      }
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Masuk dengan Google belum berhasil.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleConfirmGoogleSignIn(usePending: boolean) {
    if (mode === 'demo' || !onSignInGoogle) {
      onNotify('Mode demo: masuk dengan Google tersedia saat terhubung ke Firebase.');
      return;
    }
    setAuthBusy(true);
    try {
      await onSignInGoogle(usePending);
      setSwitchPrompt(null);
      onNotify('Berhasil masuk dengan Google.');
      window.setTimeout(() => window.location.reload(), 500);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Masuk dengan Google belum berhasil.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleConfirmSignOut() {
    if (!onSignOut) return;
    setAuthBusy(true);
    try {
      await onSignOut();
      setSignOutOpen(false);
      window.location.reload();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Keluar akun belum berhasil.');
      setAuthBusy(false);
    }
  }

  function openExport() {
    if (mode === 'demo') {
      dataNotice(onNotify);
      return;
    }
    if (onExport) setExportOpen(true);
  }

  function openWipe() {
    if (mode === 'demo') {
      dataNotice(onNotify);
      return;
    }
    if (onWipe) setWipeOpen(true);
  }

  return (
    <Stack className="fz-screen fz-settings-screen">
      <PageHeader
        eyebrow="Akun"
        title="Pengaturan"
        description="Kelola profil, tampilan, dan datamu."
        onBack={() => onNavigate('home')}
        onOpenSettings={() => onNavigate('settings')}
        settingsActive
      />

      <Grid className="fz-settings-grid">
        <Stack className="fz-settings-main" gap={4}>
          <Stack as="section" className="fz-card fz-settings-section" gap={3}>
            <Row justify="space-between" align="center" gap={2}>
              <p className="fz-eyebrow">Profil</p>
              {isGoogleLinked && (
                <span className="fz-account-badge">Terhubung dengan Google</span>
              )}
            </Row>
            <button className="fz-profile-card fz-profile-button" type="button" onClick={() => setProfileOpen(true)}>
              <Avatar>{getInitials(data.profile.displayName)}</Avatar>
              <Stack className="fz-settings-row-copy" gap={1}>
                <strong>{data.profile.displayName}</strong>
                <span className="fz-muted-small">
                  {isGoogleLinked ? (account?.email ?? 'Akun Google') : 'Akun tamu'}
                </span>
              </Stack>
              <Icon name="chevron-right" size={18} />
            </button>
            {isGoogleLinked ? (
              <>
                <p className="fz-settings-copy">
                  Datamu tersimpan di akun Google ini dan bisa dibuka dari perangkat lain.
                </p>
                <button
                  className="fz-secondary-button fz-account-button"
                  type="button"
                  disabled={authBusy}
                  onClick={() => setSignOutOpen(true)}
                >
                  <Icon name="logout" size={17} />
                  Keluar dari akun
                </button>
              </>
            ) : (
              <>
                <p className="fz-settings-copy">
                  Akun tamu terikat ke browser ini. Tautkan Google supaya data aman di perangkat lain, atau{' '}
                  <button className="fz-inline-link" type="button" onClick={openExport}>
                    ekspor datamu
                  </button>{' '}
                  secara berkala.
                </p>
                <Stack className="fz-account-actions" gap={2}>
                  <button
                    className="fz-primary-button fz-account-button"
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleLinkGoogle()}
                  >
                    <Icon name="google" size={18} />
                    {authBusy ? 'Menghubungkan...' : 'Tautkan akun Google'}
                  </button>
                  <p className="fz-settings-copy fz-account-switch-copy">
                    Sudah pernah masuk sebelumnya?{' '}
                    <button
                      className="fz-inline-link"
                      type="button"
                      disabled={authBusy}
                      onClick={() => {
                        if (mode === 'demo' || !onSignInGoogle) {
                          onNotify('Mode demo: masuk dengan Google tersedia saat terhubung ke Firebase.');
                          return;
                        }
                        if (hasGuestData) {
                          setSwitchPrompt({
                            usePending: false,
                            reason: 'Masuk ke akun Google yang sudah ada',
                          });
                        } else {
                          void handleConfirmGoogleSignIn(false);
                        }
                      }}
                    >
                      Masuk dengan Google
                    </button>
                  </p>
                </Stack>
              </>
            )}
          </Stack>

          <Stack as="section" className="fz-card fz-settings-section" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Keuangan</p>
              <h2 className="fz-section-title">Dompet, anggaran, dan kategori</h2>
            </Stack>
            <Stack className="fz-settings-rows">
              <button className="fz-settings-row" type="button" onClick={onManageWallets}>
                <span className="fz-settings-row-icon"><Icon name="wallet" size={18} /></span>
                <span className="fz-settings-row-copy">
                  <strong>Kelola dompet</strong>
                  <small>Tambah, ubah nama, atau hapus dompet ({data.wallets.length} aktif).</small>
                </span>
                <Icon name="chevron-right" size={18} />
              </button>
              <button className="fz-settings-row" type="button" onClick={onManageBudgets}>
                <span className="fz-settings-row-icon"><Icon name="target" size={18} /></span>
                <span className="fz-settings-row-copy">
                  <strong>Anggaran bulanan</strong>
                  <small>Atur batas belanja per kategori ({data.budgets.length} aktif).</small>
                </span>
                <Icon name="chevron-right" size={18} />
              </button>
              <button className="fz-settings-row" type="button" onClick={onManageCategories}>
                <span className="fz-settings-row-icon"><Icon name="list" size={18} /></span>
                <span className="fz-settings-row-copy">
                  <strong>Kategori transaksi</strong>
                  <small>Tambah atau hapus kategori kustom ({data.categories.length} aktif).</small>
                </span>
                <Icon name="chevron-right" size={18} />
              </button>
            </Stack>
          </Stack>

          <Stack as="section" className="fz-card fz-settings-section" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Data</p>
              <h2 className="fz-section-title">Pemeliharaan dan cadangan</h2>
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
              <button className="fz-settings-row fz-settings-row-danger" type="button" onClick={openWipe}>
                <span className="fz-settings-row-icon"><Icon name="trash" size={18} /></span>
                <span className="fz-settings-row-copy">
                  <strong>Hapus semua data</strong>
                  <small>Hapus seluruh data akun ini.</small>
                </span>
                <Icon name="chevron-right" size={18} />
              </button>
            </Stack>
          </Stack>
        </Stack>

        <Stack as="aside" className="fz-settings-side" gap={4}>
          <Stack as="section" className="fz-card fz-settings-section" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Tampilan</p>
              <h2 className="fz-section-title">Tema aplikasi</h2>
            </Stack>
            <div
              className="fz-segmented fz-theme-segmented has-slider"
              role="group"
              aria-label="Tema aplikasi"
              style={{
                '--seg-count': 3,
                '--seg-index': theme === 'light' ? 0 : theme === 'dark' ? 1 : 2,
              } as CSSProperties}
            >
              <span className="fz-segmented-slider" aria-hidden="true" />
              <button type="button" aria-pressed={theme === 'light'} onClick={() => onThemeChange('light')}>Terang</button>
              <button type="button" aria-pressed={theme === 'dark'} onClick={() => onThemeChange('dark')}>Gelap</button>
              <button type="button" aria-pressed={theme === 'system'} onClick={() => onThemeChange('system')}>Ikuti perangkat</button>
            </div>
          </Stack>

          <Stack as="section" className="fz-card fz-settings-section" gap={2}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Sen</p>
              <h2 className="fz-section-title">
                {mode === 'cloud' && isSenConfigured() ? 'Sen siap digunakan' : 'Sen belum aktif'}
              </h2>
            </Stack>
            <p className="fz-settings-copy">
              Foto dan percakapan akan dikirim ke Google (paket gratis dapat dipakai untuk perbaikan produk) saat Sen aktif.
            </p>
            {mode === 'cloud' && onClearChatLogs && (
              <button
                className="fz-secondary-button"
                type="button"
                onClick={() => {
                  void onClearChatLogs().then(
                    () => onNotify('Riwayat chat Sen dihapus.'),
                    () => onNotify('Riwayat chat belum bisa dihapus.'),
                  );
                }}
              >
                <Icon name="trash" size={16} /> Hapus riwayat chat Sen
              </button>
            )}
          </Stack>

          <Stack as="section" className="fz-card fz-settings-section" gap={3}>
            <Row gap={3} align="center">
              <img className="fz-brand-logo" src="/icons/finz-192.png?v=3" alt="Finz" width={40} height={40} />
              <Stack gap={1}>
                <p className="fz-eyebrow">Tentang</p>
                <h2 className="fz-section-title">Finz versi {APP_VERSION}</h2>
              </Stack>
            </Row>
            <p className="fz-settings-copy">
              {isSenConfigured()
                ? 'Aplikasi keuangan pribadi open source (Lisensi MIT). Data tersimpan di akun Firebase milikmu; Sen hanya mengirim pesan atau foto struk saat kamu memakainya.'
                : 'Aplikasi keuangan pribadi open source (Lisensi MIT). Data tersimpan di akun Firebase milikmu; Sen belum aktif.'}
            </p>
            <Stack className="fz-settings-rows">
              <a
                className="fz-settings-row fz-settings-link"
                href="https://github.com/Al-Faith"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="fz-settings-row-icon"><Icon name="user" size={18} /></span>
                <span className="fz-settings-row-copy">
                  <strong>Fielette (@Al-Faith)</strong>
                  <small>Creator &amp; Product Lead</small>
                </span>
                <Icon name="external-link" size={16} />
              </a>
              <a
                className="fz-settings-row fz-settings-link"
                href="https://github.com/Al-Faith/Finz"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="fz-settings-row-icon"><Icon name="github" size={18} /></span>
                <span className="fz-settings-row-copy">
                  <strong>Kode sumber di GitHub</strong>
                  <small>github.com/Al-Faith/Finz</small>
                </span>
                <Icon name="external-link" size={16} />
              </a>
            </Stack>
          </Stack>
        </Stack>
      </Grid>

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

      {wipeOpen && onWipe && (
        <WipeSheet
          onClose={() => setWipeOpen(false)}
          onRun={onWipe}
          onNotify={onNotify}
        />
      )}

      {switchPrompt && (
        <Sheet onClose={() => setSwitchPrompt(null)} labelledBy="fz-google-switch-title">
          {(close) => (
            <>
              <div className="fz-sheet-handle" aria-hidden="true" />
              <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
                <Stack gap={1}>
                  <p className="fz-eyebrow">Akun Google</p>
                  <h2 className="fz-display" id="fz-google-switch-title">{switchPrompt.reason}</h2>
                </Stack>
                <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
                  <Icon name="close" size={20} />
                </button>
              </Row>
              <Stack className="fz-sheet-body" gap={3}>
                <p className="fz-settings-copy">
                  Masuk ke akun Google tersebut akan membuka data yang tersimpan di akun Google itu. Data akun tamu di browser ini tidak digabung otomatis; ekspor dulu jika perlu.
                </p>
              </Stack>
              <Stack as="footer" className="fz-sheet-footer" gap={2}>
                <button
                  className="fz-primary-button"
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleConfirmGoogleSignIn(switchPrompt.usePending)}
                >
                  <Icon name="google" size={18} />
                  {authBusy ? 'Masuk...' : 'Lanjut masuk dengan Google'}
                </button>
                <button
                  className="fz-secondary-button"
                  type="button"
                  disabled={authBusy}
                  onClick={() => close()}
                >
                  Batal
                </button>
              </Stack>
            </>
          )}
        </Sheet>
      )}

      {signOutOpen && (
        <Sheet onClose={() => setSignOutOpen(false)} labelledBy="fz-signout-title">
          {(close) => (
            <>
              <div className="fz-sheet-handle" aria-hidden="true" />
              <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
                <Stack gap={1}>
                  <p className="fz-eyebrow">Akun</p>
                  <h2 className="fz-display" id="fz-signout-title">Keluar dari akun Google?</h2>
                </Stack>
                <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
                  <Icon name="close" size={20} />
                </button>
              </Row>
              <Stack className="fz-sheet-body" gap={3}>
                <p className="fz-settings-copy">
                  Datamu tetap aman di akun Google ({account?.email ?? 'Google'}) dan bisa dibuka lagi kapan saja dengan masuk ulang.
                </p>
              </Stack>
              <Stack as="footer" className="fz-sheet-footer" gap={2}>
                <button
                  className="fz-primary-button"
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleConfirmSignOut()}
                >
                  {authBusy ? 'Keluar...' : 'Ya, keluar'}
                </button>
                <button
                  className="fz-secondary-button"
                  type="button"
                  disabled={authBusy}
                  onClick={() => close()}
                >
                  Batal
                </button>
              </Stack>
            </>
          )}
        </Sheet>
      )}
    </Stack>
  );
}

function WipeSheet({
  onClose,
  onRun,
  onNotify,
}: {
  onClose: () => void;
  onRun: (options?: WipeOptions) => Promise<WipeResult>;
  onNotify: (message: string) => void;
}) {
  const [step, setStep] = useState<'confirm' | 'progress' | 'result'>('confirm');
  const [typed, setTyped] = useState('');
  const [progress, setProgress] = useState<WipeProgress>({ stage: 'Menyiapkan', percent: 0 });
  const [result, setResult] = useState<WipeResult | null>(null);
  const [notice, setNotice] = useState('');
  const busy = step === 'progress';
  const canRun = typed.trim() === 'HAPUS';

  async function run() {
    if (!canRun) return;
    setNotice('');
    setProgress({ stage: 'Menyiapkan', percent: 0 });
    setStep('progress');
    try {
      const outcome = await onRun({ onProgress: setProgress });
      setResult(outcome);
      setStep('result');
      if (outcome.kind === 'done') {
        onNotify('Semua data sudah dihapus.');
        window.setTimeout(() => window.location.reload(), 1400);
      } else {
        onNotify('Data sudah dihapus. Akun login belum bisa dihapus.');
      }
    } catch {
      setTyped('');
      setStep('confirm');
      setNotice('Data belum bisa dihapus. Coba lagi.');
    }
  }

  return (
    <Sheet
      onClose={() => {
        if (!busy && step !== 'result') onClose();
      }}
      labelledBy="fz-wipe-title"
    >
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Data</p>
              <h2 className="fz-display" id="fz-wipe-title">Hapus semua data</h2>
            </Stack>
            {step !== 'result' && (
              <button
                className="fz-icon-button"
                type="button"
                aria-label="Tutup"
                disabled={busy}
                onClick={() => close()}
              >
                <Icon name="close" size={20} />
              </button>
            )}
          </Row>

          <Stack className="fz-sheet-body" gap={3}>
            {step === 'confirm' && (
              <>
                <p className="fz-form-warning">
                  Semua dompet, transaksi, target tabungan, dan riwayat Sen akan dihapus. Tindakan ini tidak bisa
                  dibatalkan.
                </p>
                <label className="fz-field">
                  <span>Ketik HAPUS untuk melanjutkan</span>
                  <input
                    value={typed}
                    autoComplete="off"
                    aria-label="Ketik HAPUS untuk melanjutkan"
                    onChange={(event) => {
                      setTyped(event.target.value);
                      setNotice('');
                    }}
                  />
                </label>
                {notice && <p className="fz-form-notice">{notice}</p>}
              </>
            )}

            {step === 'progress' && (
              <>
                <p className="fz-settings-copy">{progress.stage}...</p>
                <div
                  className="fz-wipe-progress"
                  role="progressbar"
                  aria-label="Progres penghapusan"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress.percent}
                >
                  <span style={{ transform: `scaleX(${progress.percent / 100})` }} />
                </div>
                <p className="fz-settings-copy">{progress.percent}%</p>
                <p className="fz-form-warning">Jangan tutup halaman ini sampai proses selesai.</p>
              </>
            )}

            {step === 'result' && result && (
              <>
                {result.kind === 'done' ? (
                  <>
                    <p className="fz-settings-copy">Semua data sudah dihapus.</p>
                    <p className="fz-settings-copy">Aplikasi akan dimuat ulang sebagai akun baru.</p>
                  </>
                ) : (
                  <p className="fz-settings-copy">{result.message}</p>
                )}
              </>
            )}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            {step === 'confirm' && (
              <>
                <button
                  className="fz-danger-button"
                  type="button"
                  disabled={!canRun}
                  onClick={() => void run()}
                >
                  Hapus semua data
                </button>
                <button className="fz-secondary-button" type="button" onClick={() => close()}>Batal</button>
              </>
            )}
            {step === 'result' && (
              <button className="fz-primary-button" type="button" onClick={() => window.location.reload()}>
                Muat ulang aplikasi
              </button>
            )}
          </Stack>
        </>
      )}
    </Sheet>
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
