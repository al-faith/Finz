import { useEffect, useState } from 'react';
import { createFinanceRepository } from '../data/create-repository';
import type { FinanceRepository } from '../data/repository';
import { CatatSheet } from '../components/CatatSheet';
import { DesktopSidebar } from '../components/DesktopSidebar';
import { MobileTabBar } from '../components/MobileTabBar';
import { HomeScreen } from '../screens/HomeScreen';
import { TransactionsScreen } from '../screens/TransactionsScreen';
import { SenScreen } from '../screens/SenScreen';
import { SavingsScreen } from '../screens/SavingsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { useAppRoute } from './useAppRoute';
import { useFinanceSnapshot } from './useFinanceSnapshot';
import { getInitials } from '../design/format';
import '../design/app.css';

export default function NewFinzApp() {
  const [repository, setRepository] = useState<FinanceRepository | null>(null);
  const [repositoryError, setRepositoryError] = useState<string | null>(null);
  const snapshot = useFinanceSnapshot(repository);
  const { route, navigate } = useAppRoute();
  const [catatOpen, setCatatOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [keyboardOpen, setKeyboardOpen] = useState(false);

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

  if (repositoryError) {
    return (
      <div className="fz-app fz-loading" data-theme={theme}>
        <span className="fz-brand-mark">F</span>
        <p>{repositoryError}</p>
      </div>
    );
  }

  if (snapshot.status === 'loading') {
    return (
      <div className="fz-app fz-loading" data-theme={theme}>
        <span className="fz-brand-mark">F</span>
        <p>Memuat data...</p>
      </div>
    );
  }

  if (snapshot.status === 'error') {
    return (
      <div className="fz-app fz-loading" data-theme={theme}>
        <span className="fz-brand-mark">F</span>
        <p>{snapshot.message}</p>
      </div>
    );
  }

  if (snapshot.status === 'wipe-pending') {
    return (
      <div className="fz-app fz-loading" data-theme={theme}>
        <span className="fz-brand-mark">F</span>
        <p>Penghapusan data belum selesai. Muat ulang setelah proses selesai.</p>
      </div>
    );
  }

  const data = snapshot.data;
  const mode = repository?.mode ?? 'demo';
  const initials = getInitials(data.profile.displayName);
  const openSettings = () => navigate('settings');

  return (
    <div className={`fz-app${route === 'sen' ? ' fz-app-sen' : ''}${keyboardOpen ? ' fz-keyboard-open' : ''}`} data-theme={theme}>
      <DesktopSidebar
        active={route}
        displayName={data.profile.displayName}
        initials={initials}
        onNavigate={navigate}
        onCatat={() => setCatatOpen(true)}
        onOpenSettings={openSettings}
      />

      <div className="fz-shell">
        <main className="fz-main">
          {route === 'home' && (
            <HomeScreen
              data={data}
              onNavigate={navigate}
              onCatat={() => setCatatOpen(true)}
              onSettings={openSettings}
            />
          )}
          {route === 'transactions' && (
            <TransactionsScreen
              data={data}
              onCatat={() => setCatatOpen(true)}
              onSettings={openSettings}
            />
          )}
          {route === 'sen' && (
            <SenScreen
              data={data}
              onNavigate={navigate}
              onCatat={() => setCatatOpen(true)}
              onSettings={openSettings}
            />
          )}
          {route === 'savings' && <SavingsScreen data={data} onSettings={openSettings} />}
          {route === 'settings' && (
            <SettingsScreen
              data={data}
              mode={mode}
              theme={theme}
              onThemeChange={setTheme}
              onNavigate={navigate}
            />
          )}
        </main>

        <MobileTabBar active={route} onNavigate={navigate} onCatat={() => setCatatOpen(true)} />
      </div>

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
        />
      )}
    </div>
  );
}
