import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hasFirebaseConfig, type RuntimeEnv } from '../config/env';
import { createFinanceRepository } from '../data/create-repository';
import { loadCachedSnapshot } from '../data/snapshot-cache';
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
import { BudgetManagerSheet } from '../components/BudgetManagerSheet';
import { CatatSheet } from '../components/CatatSheet';
import { CategoryManagerSheet } from '../components/CategoryManagerSheet';
import { DesktopSidebar } from '../components/DesktopSidebar';
import { MobileTabBar } from '../components/MobileTabBar';
import { NamePromptSheet } from '../components/NamePromptSheet';
import { Toast, type ToastMessage } from '../components/Toast';
import { WalletManagerSheet } from '../components/WalletManagerSheet';
import { HomeScreen } from '../screens/HomeScreen';
import { TransactionsScreen } from '../screens/TransactionsScreen';
import { SenScreen } from '../screens/SenScreen';
import { SavingsScreen } from '../screens/SavingsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { useAppRoute } from './useAppRoute';
import { useFinanceSnapshot } from './useFinanceSnapshot';
import { getInitials } from '../design/format';
import { slideDirection } from './route-motion';
import { syncThemeChrome } from './theme-chrome';
import {
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
  type ThemePreference,
} from './theme-preference';
import '../design/app.css';
import '../design/dock.css';

const NAME_PROMPT_KEY = 'finz:name-prompted';

function LoadingScreen({
  message,
  theme,
  enter,
}: {
  message: string;
  theme: 'light' | 'dark';
  enter: boolean;
}) {
  return (
    <div
      className={`fz-app fz-loading${enter ? ' fz-loading-enter' : ''}`}
      data-theme={theme}
      data-motion="system"
      role="status"
      aria-live="polite"
    >
      <img
        className="fz-loading-logo"
        src="/icons/finz-192.png?v=3"
        alt="Finz"
        width={68}
        height={68}
      />
      <p>{message}</p>
    </div>
  );
}

function WipePendingScreen({
  theme,
  onContinue,
}: {
  theme: 'light' | 'dark';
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
    <div className="fz-app fz-wipe-pending" data-theme={theme} data-motion="system">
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
  const previousRoute = routeRef.current;
  const direction = slideDirection(previousRoute, route);
  const fromSen = previousRoute === 'sen' && route !== 'sen';
  const toSen = route === 'sen' && previousRoute !== 'sen';
  const routeMotionClass = toSen
    ? 'fz-route-to-sen'
    : fromSen
      ? 'fz-route-from-sen'
      : `fz-route-${direction}`;
  const [catatOpen, setCatatOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletManagerOpen, setWalletManagerOpen] = useState(false);
  const [budgetManagerOpen, setBudgetManagerOpen] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [namePromptOpen, setNamePromptOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => loadThemePreference());
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const theme = resolveTheme(themePreference, systemDark);
  const [cached] = useState(() => {
    const env = (import.meta as unknown as { env?: RuntimeEnv }).env ?? {};
    return hasFirebaseConfig(env) ? loadCachedSnapshot() : null;
  });
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [loadingVisible, setLoadingVisible] = useState(false);
  const loading = !repositoryError && !cached && (!repository || snapshot.status === 'loading');

  useLayoutEffect(() => {
    syncThemeChrome(theme);
  }, [theme]);

  useEffect(() => {
    if (!loading) {
      setLoadingVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setLoadingVisible(true), 450);
    return () => window.clearTimeout(timer);
  }, [loading]);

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

  useLayoutEffect(() => {
    routeRef.current = route;
    const shell = document.querySelector<HTMLElement>('.fz-shell');
    if (shell) shell.scrollTop = 0;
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
    void actions.createWallet(input).then(
      () => notify('Dompet ditambahkan.'),
      () => notify('Dompet belum bisa disimpan. Coba lagi.'),
    );
  }

  async function renameWallet(id: string, name: string) {
    const actions = repository?.actions;
    if (!actions?.updateWallet) return;
    await actions.updateWallet(id, name);
    notify('Nama dompet diperbarui.');
  }

  async function removeWallet(id: string) {
    const actions = repository?.actions;
    if (!actions?.deleteWallet) return;
    await actions.deleteWallet(id);
    notify('Dompet dihapus.');
  }

  async function saveBudget(categoryId: string, monthlyLimit: number) {
    const actions = repository?.actions;
    if (!actions?.upsertBudget) return;
    await actions.upsertBudget({ categoryId, monthlyLimit });
    notify('Anggaran disimpan.');
  }

  async function removeBudget(id: string) {
    const actions = repository?.actions;
    if (!actions?.deleteBudget) return;
    await actions.deleteBudget(id);
    notify('Anggaran dihapus.');
  }

  async function addCategory(input: { name: string; type: 'income' | 'expense' }) {
    const actions = repository?.actions;
    if (!actions?.createCategory) return;
    await actions.createCategory(input);
    notify('Kategori ditambahkan.');
  }

  async function removeCategory(id: string) {
    const actions = repository?.actions;
    if (!actions?.deleteCategory) return;
    await actions.deleteCategory(id);
    notify('Kategori dihapus.');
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
    return <LoadingScreen message={repositoryError} theme={theme} enter={false} />;
  }

  if (snapshot.status === 'error') {
    return <LoadingScreen message={snapshot.message} theme={theme} enter={false} />;
  }

  if (snapshot.status === 'wipe-pending') {
    return <WipePendingScreen theme={theme} onContinue={wipeAllData} />;
  }

  if (snapshot.status === 'loading' && !cached) {
    if (!loadingVisible) return <div className="fz-app fz-loading-blank" data-theme={theme} data-motion="system" aria-busy="true" />;
    return <LoadingScreen message="Memuat data..." theme={theme} enter />;
  }

  const data = snapshot.status === 'ready' ? snapshot.data : cached!.data;
  const activeMonthTruncated = snapshot.status === 'ready' ? snapshot.monthTruncated : cached!.monthTruncated;
  const activePendingWrites = snapshot.status === 'ready' ? snapshot.pendingWrites : false;
  const mode = repository?.mode ?? (cached ? 'cloud' : 'demo');
  const initials = getInitials(data.profile.displayName);
  const openSettings = () => navigate('settings');

  return (
    <div
      className={`fz-app${route === 'sen' ? ' fz-app-sen' : ''}${keyboardOpen ? ' fz-keyboard-open' : ''}`}
      data-theme={theme}
      data-motion="system"
    >
      <DesktopSidebar
        active={route}
        displayName={data.profile.displayName}
        initials={initials}
        mode={mode}
        account={repository?.account}
        onNavigate={navigate}
        onCatat={() => setCatatOpen(true)}
        onOpenSettings={openSettings}
      />

      <div className="fz-shell">
        <main className="fz-main">
          <div key={route} className={`fz-route ${routeMotionClass}`}>
            {route === 'home' && (
              <HomeScreen
                data={data}
                monthTruncated={activeMonthTruncated}
                onNavigate={navigate}
                onCatat={() => setCatatOpen(true)}
                onSettings={openSettings}
                onAddWallet={() => setWalletOpen(true)}
                onManageWallets={() => setWalletManagerOpen(true)}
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
                repository={repository}
                keyboardOpen={keyboardOpen}
                onNavigate={navigate}
                onCatat={() => setCatatOpen(true)}
                onSettings={openSettings}
                onNotify={notify}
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
                account={repository?.account}
                theme={themePreference}
                onThemeChange={changeTheme}
                onSaveName={saveDisplayName}
                onLinkGoogle={repository?.actions?.linkGoogleAccount}
                onSignInGoogle={repository?.actions?.signInWithGoogle}
                onSignOut={repository?.actions?.signOutAccount}
                onManageWallets={() => setWalletManagerOpen(true)}
                onManageBudgets={() => setBudgetManagerOpen(true)}
                onManageCategories={() => setCategoryManagerOpen(true)}
                onClearChatLogs={repository?.actions?.clearChatLogs}
                onRecompute={repository?.actions ? recomputeBalances : undefined}
                onExport={repository?.actions ? exportData : undefined}
                onWipe={repository?.actions ? wipeAllData : undefined}
                onNotify={notify}
                onNavigate={navigate}
              />
            )}
          </div>
        </main>
      </div>

      {route !== 'sen' && (
        <MobileTabBar
          screen={route}
          active={route}
          fromSen={fromSen}
          onNavigate={navigate}
          onCatat={() => setCatatOpen(true)}
        />
      )}

      {activePendingWrites && (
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

      {walletManagerOpen && (
        <WalletManagerSheet
          wallets={data.wallets}
          readOnly={!repository?.actions}
          onClose={() => setWalletManagerOpen(false)}
          onAddWallet={() => setWalletOpen(true)}
          onRenameWallet={repository?.actions ? renameWallet : undefined}
          onDeleteWallet={repository?.actions ? removeWallet : undefined}
        />
      )}

      {budgetManagerOpen && (
        <BudgetManagerSheet
          budgets={data.budgets}
          categories={data.categories}
          readOnly={!repository?.actions}
          onClose={() => setBudgetManagerOpen(false)}
          onSaveBudget={repository?.actions ? saveBudget : undefined}
          onDeleteBudget={repository?.actions ? removeBudget : undefined}
        />
      )}

      {categoryManagerOpen && (
        <CategoryManagerSheet
          categories={data.categories}
          readOnly={!repository?.actions}
          onClose={() => setCategoryManagerOpen(false)}
          onCreateCategory={repository?.actions ? addCategory : undefined}
          onDeleteCategory={repository?.actions ? removeCategory : undefined}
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
