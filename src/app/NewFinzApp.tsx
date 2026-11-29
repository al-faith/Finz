import { useEffect, useMemo, useState } from 'react';
import { DEMO_SNAPSHOT } from '../data/demo-data';
import { InMemoryFinanceRepository } from '../data/in-memory-repository';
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
  const repository = useMemo(() => new InMemoryFinanceRepository(DEMO_SNAPSHOT), []);
  const snapshot = useFinanceSnapshot(repository);
  const { route, navigate } = useAppRoute();
  const [catatOpen, setCatatOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [keyboardOpen, setKeyboardOpen] = useState(false);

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

  if (snapshot.status === 'loading') {
    return (
      <div className="fz-app fz-loading" data-theme={theme}>
        <span className="fz-brand-mark">F</span>
        <p>Memuat data demo...</p>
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

  const data = snapshot.data;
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
