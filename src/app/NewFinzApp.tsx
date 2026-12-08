import { useCallback, useEffect, useRef, useState } from 'react';
import { createFinanceRepository } from '../data/create-repository';
import type {
  CreateTransactionInput,
  CreateWalletInput,
  ExportData,
  FinanceRepository,
  RecomputeResult,
  WipeOptions,
  WipeProgress,
  WipeResult,
} from '../data/repository';
import { AddWalletSheet } from '../components/AddWalletSheet';
import { CatatSheet } from '../components/CatatSheet';
import { DesktopSidebar } from '../components/DesktopSidebar';
import { MobileTabBar } from '../components/MobileTabBar';
import { NamePromptSheet } from '../components/NamePromptSheet';
import { Toast, type ToastMessage } from '../components/Toast';
import { HomeScreen } from '../screens/HomeScreen';
import { TransactionsScreen } from '../screens/TransactionsScreen';
import { SenScreen } from '../screens/SenScreen';
import { SavingsScreen } from '../screens/SavingsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { useAppRoute } from './useAppRoute';
import { useFinanceSnapshot } from './useFinanceSnapshot';
import { getInitials } from '../design/format';
import { slideDirection } from './route-motion';
import {
  loadMotionPreference,
  resolveMotion,
  saveMotionPreference,
  type MotionPreference,
} from './motion-preference';
import {
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
  type ThemePreference,
} from './theme-preference';
import '../design/app.css';

const NAME_PROMPT_KEY = 'finz:name-prompted';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function LoadingScreen({
  message,
  theme,
  motion,
  enter,
}: {
  message: string;
  theme: 'light' | 'dark';
  motion: MotionPreference;
  enter: boolean;
}) {
  return (
    <div
      className={`fz-app fz-loading${enter ? ' fz-loading-enter' : ''}`}
      data-theme={theme}
      data-motion={motion}
      role="status"
      aria-live="polite"
    >
      <span className="fz-brand-mark">F</span>
      <p>{message}</p>
    </div>
  );
}

function WipePendingScreen({
  theme,
  motion,
  onContinue,
}: {
  theme: 'light' | 'dark';
  motion: MotionPreference;
  onContinue: (options?: WipeOptions) => Promise<WipeResult>;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<WipeProgress>({ stage: 'Menyiapkan', percent: 0 });
  const [result, setResult] = useState<WipeResult | null>(null);
  const [notice, setNotice] = useState('');

  async function run() {
    setBusy(true);
    setNotice('');
    setProgress({ stage: 'Menyiapkan', percent: 0 });
    try {
      const outcome = await onContinue({ onProgress: setProgress });
      setResult(outcome);
      setBusy(false);
      if (outcome.kind === 'done') window.setTimeout(() => window.location.reload(), 1400);
    } catch {
      setBusy(false);
      setNotice('Penghapusan belum bisa dilanjutkan. Coba lagi.');
    }
  }

  return (
    <div className="fz-app fz-wipe-pending" data-theme={theme} data-motion={motion}>
      <div className="fz-card fz-wipe-card" role="status" aria-live="polite">
        <span className="fz-brand-mark">F</span>
        {result ? (
          <>
            <h1 className="fz-section-title">
              {result.kind === 'done' ? 'Semua data sudah dihapus.' : 'Data sudah dihapus.'}
            </h1>
            <p className="fz-settings-copy">
              {result.kind === 'done'
                ? 'Aplikasi akan dimuat ulang sebagai akun baru.'
                : result.message}
            </p>
            <button className="fz-primary-button" type="button" onClick={() => window.location.reload()}>
              Muat ulang aplikasi
            </button>
          </>
        ) : (
          <>
            <h1 className="fz-section-title">Penghapusan data belum selesai.</h1>
            <p className="fz-settings-copy">
              Data akun ini sedang dihapus. Lanjutkan agar tidak ada data yang tersisa.
            </p>
            {busy ? (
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
              </>
            ) : (
              <button className="fz-primary-button" type="button" onClick={() => void run()}>
                Lanjutkan penghapusan
              </button>
            )}
            {notice && <p className="fz-form-notice">{notice}</p>}
          </>
        )}
      </div>
    </div>
  );
}

export default function NewFinzApp() {
  const [repository, setRepository] = useState<FinanceRepository | null>(null);
  const [repositoryError, setRepositoryError] = useState<string | null>(null);
  const snapshot = useFinanceSnapshot(repository);
  const { route, navigate } = useAppRoute();
  const routeRef = useRef(route);
  const direction = slideDirection(routeRef.current, route);
  const [catatOpen, setCatatOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [namePromptOpen, setNamePromptOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => loadThemePreference());
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [motion, setMotion] = useState<MotionPreference>(() => loadMotionPreference());
  const [systemReducesMotion, setSystemReducesMotion] = useState(
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
  );
  const theme = resolveTheme(themePreference, systemDark);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [loadingVisible, setLoadingVisible] = useState(false);
  const loading = !repositoryError && (!repository || snapshot.status === 'loading');

  useEffect(() => {
    if (!loading) {
      setLoadingVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setLoadingVisible(true), 200);
    return () => window.clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setSystemReducesMotion(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    let active = true;
    createFinanceRepository().then(
      (created) => {
        if (active) setRepository(created);
      },
      (error: unknown) => {
        if (active) {
          setRepositoryError(error instanceof Error ? error.message : 'Data belum bisa dimuat.');
        }
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (snapshot.status !== 'ready') return;
    if (repository?.mode !== 'cloud' || !repository.actions) return;
    if (snapshot.data.profile.displayName !== 'Sahabat') return;
    if (window.localStorage.getItem(NAME_PROMPT_KEY)) return;
    setNamePromptOpen(true);
  }, [repository, snapshot]);

  useEffect(() => {
    const root = document.documentElement;
    if (route !== 'sen') {
      setKeyboardOpen(false);
      root.style.removeProperty('--fz-sen-viewport-height');
      return;
    }

    const viewport = window.visualViewport;
    if (!viewport) return;

    let baseline = window.innerHeight;
    const update = () => {
      const visibleHeight = Math.min(window.innerHeight, viewport.height);
      const open = baseline - visibleHeight > 120;
      setKeyboardOpen(open);
      if (open) root.style.setProperty('--fz-sen-viewport-height', `${viewport.height}px`);
      else root.style.removeProperty('--fz-sen-viewport-height');
    };
    const resetBaseline = () => {
      baseline = window.innerHeight;
      update();
    };

    viewport.addEventListener('resize', update);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', resetBaseline);
    update();

    return () => {
      viewport.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', resetBaseline);
      root.style.removeProperty('--fz-sen-viewport-height');
    };
  }, [route]);

  useEffect(() => {
    routeRef.current = route;
    const shell = document.querySelector<HTMLElement>('.fz-shell');
    if (shell) shell.scrollTo({ top: 0, behavior: 'auto' });
  }, [route]);

  const loadMonth = useCallback(
    (month: string) => repository?.loadMonth?.(month)
      ?? Promise.resolve({ items: [], truncated: false }),
    [repository],
  );

  const loadRange = useCallback(
    (from: string, to: string) => repository?.loadRange?.(from, to)
      ?? Promise.resolve({ items: [], truncated: false }),
    [repository],
  );

  function changeMotion(next: MotionPreference) {
    setMotion(next);
    saveMotionPreference(next);
  }

  function changeTheme(next: ThemePreference) {
    setThemePreference(next);
    saveThemePreference(next);
  }

  function saveDisplayName(name: string) {
    const actions = repository?.actions;
    if (!actions) {
      notify('Mode demo: data tidak disimpan.');
      return;
    }
    void actions.setDisplayName(name).catch(() => {
      notify('Nama belum bisa disimpan. Coba lagi.');
    });
  }

  function recomputeBalances(): Promise<RecomputeResult> {
    const actions = repository?.actions;
    if (!actions) return Promise.reject(new Error('Mode demo: data tidak disimpan.'));
    return actions.recomputeBalances();
  }

  function exportData(): Promise<ExportData> {
    const actions = repository?.actions;
    if (!actions) return Promise.reject(new Error('Mode demo: data tidak disimpan.'));
    return actions.exportData();
  }

  function wipeAllData(options?: WipeOptions): Promise<WipeResult> {
    const actions = repository?.actions;
    if (!actions) return Promise.reject(new Error('Mode demo: data tidak disimpan.'));
    return actions.wipeAllData(options).then((result) => {
      window.localStorage.removeItem(NAME_PROMPT_KEY);
      return result;
    });
  }

  function notify(message: string, actionLabel?: string, onAction?: () => void) {
    setToast({ id: Date.now(), message, actionLabel, onAction });
  }

  function saveWallet(input: CreateWalletInput) {
    const actions = repository?.actions;
    setWalletOpen(false);
    if (!actions) {
      notify('Mode demo: dompet belum tersimpan.');
      return;
    }
    void actions.createWallet(input).catch(() => {
      notify('Dompet belum bisa disimpan. Coba lagi.');
    });
  }

  function saveTransaction(input: CreateTransactionInput) {
    const actions = repository?.actions;
    setCatatOpen(false);
    if (!actions) return;
    const write = actions.createTransaction(input);
    notify('Tersimpan', 'Urungkan', () => {
      void write
        .then((id) => actions.softDeleteTransaction(id))
        .catch(() => notify('Transaksi belum bisa diurungkan. Coba lagi.'));
    });
    void write.catch(() => {
      notify('Transaksi belum bisa disimpan. Coba lagi.');
    });
  }

  function deleteTransaction(id: string) {
    const actions = repository?.actions;
    if (!actions) return;
    const deletion = actions.softDeleteTransaction(id);
    notify('Dihapus', 'Urungkan', () => {
      void deletion
        .then(() => actions.restoreTransaction(id))
        .catch(() => notify('Transaksi belum bisa dipulihkan. Coba lagi.'));
    });
    void deletion.catch(() => {
      notify('Transaksi belum bisa dihapus. Coba lagi.');
    });
  }

  function saveName(name: string) {
    setNamePromptOpen(false);
    window.localStorage.setItem(NAME_PROMPT_KEY, '1');
    const actions = repository?.actions;
    if (!actions) return;
    void actions.setDisplayName(name).catch(() => {
      notify('Nama belum bisa disimpan. Coba lagi.');
    });
  }

  function skipName() {
    setNamePromptOpen(false);
    window.localStorage.setItem(NAME_PROMPT_KEY, '1');
  }

  if (repositoryError) {
    return <LoadingScreen message={repositoryError} theme={theme} motion={motion} enter={false} />;
  }

  if (snapshot.status === 'loading') {
    if (!loadingVisible) return <div className="fz-app fz-loading-blank" data-theme={theme} data-motion={motion} aria-busy="true" />;
    return <LoadingScreen message="Memuat data..." theme={theme} motion={motion} enter />;
  }

  if (snapshot.status === 'error') {
    return <LoadingScreen message={snapshot.message} theme={theme} motion={motion} enter={false} />;
  }

  if (snapshot.status === 'wipe-pending') {
    return <WipePendingScreen theme={theme} motion={motion} onContinue={wipeAllData} />;
  }

  const data = snapshot.data;
  const mode = repository?.mode ?? 'demo';
  const initials = getInitials(data.profile.displayName);
  const motionMode = resolveMotion(motion, systemReducesMotion);
  const openSettings = () => navigate('settings');

  return (
    <div
      className={`fz-app${route === 'sen' ? ' fz-app-sen' : ''}${keyboardOpen ? ' fz-keyboard-open' : ''}`}
      data-theme={theme}
      data-motion={motion}
      data-motion-mode={motionMode}
    >
      <DesktopSidebar
        active={route}
        displayName={data.profile.displayName}
        initials={initials}
        mode={mode}
        onNavigate={navigate}
        onCatat={() => setCatatOpen(true)}
        onOpenSettings={openSettings}
      />

      <div className="fz-shell">
        <main className="fz-main">
          <div key={route} className={`fz-route fz-route-${direction}`}>
            {route === 'home' && (
              <HomeScreen
                data={data}
                onNavigate={navigate}
                onCatat={() => setCatatOpen(true)}
                onSettings={openSettings}
                onAddWallet={() => setWalletOpen(true)}
              />
            )}
            {route === 'transactions' && (
              <TransactionsScreen
                data={data}
                loadMonth={loadMonth}
                loadRange={loadRange}
                onCatat={() => setCatatOpen(true)}
                onSettings={openSettings}
                onDeleteTransaction={repository?.actions ? deleteTransaction : undefined}
              />
            )}
            {route === 'sen' && (
              <SenScreen
                data={data}
                keyboardOpen={keyboardOpen}
                onNavigate={navigate}
                onCatat={() => setCatatOpen(true)}
                onSettings={openSettings}
              />
            )}
            {route === 'savings' && (
              <SavingsScreen
                data={data}
                repository={repository}
                onSettings={openSettings}
                onAddWallet={() => setWalletOpen(true)}
                onNotify={notify}
              />
            )}
            {route === 'settings' && (
              <SettingsScreen
                data={data}
                mode={mode}
                theme={themePreference}
                motion={motion}
                onThemeChange={changeTheme}
                onMotionChange={changeMotion}
                onSaveName={saveDisplayName}
                onRecompute={repository?.actions ? recomputeBalances : undefined}
                onExport={repository?.actions ? exportData : undefined}
                onWipe={repository?.actions ? wipeAllData : undefined}
                onNotify={notify}
                onNavigate={navigate}
              />
            )}
          </div>
        </main>

        {route !== 'sen' && (
          <MobileTabBar
            screen={route}
            active={route}
            onNavigate={navigate}
            onCatat={() => setCatatOpen(true)}
          />
        )}
      </div>

      {snapshot.pendingWrites && (
        <div className="fz-pending-indicator" role="status">Menunggu koneksi</div>
      )}

      {namePromptOpen && (
        <NamePromptSheet
          onClose={skipName}
          onSave={saveName}
        />
      )}

      {toast && <Toast toast={toast} onDismiss={() => setToast(null)} />}

      {catatOpen && (
        <CatatSheet
          categories={data.categories}
          wallets={data.wallets}
          today={data.today}
          onClose={() => setCatatOpen(false)}
          onOpenSen={() => {
            setCatatOpen(false);
            navigate('sen');
          }}
          onAddWallet={() => setWalletOpen(true)}
          onSave={repository?.actions ? saveTransaction : undefined}
        />
      )}

      {walletOpen && (
        <AddWalletSheet
          onClose={() => setWalletOpen(false)}
          onSave={saveWallet}
        />
      )}
    </div>
  );
}
