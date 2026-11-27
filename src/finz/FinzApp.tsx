import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createLocalFinzResponder } from '../../finz/lib/ai-agent.ts';
import { calculateFinancialAnalysis, createFinzToolExecutor } from '../../finz/lib/ai-tools.ts';
import { createFinzCloudSession, type FinzCloudSession } from '../../finz/lib/firebase.ts';
import {
  createFinzStorage,
  type CategoryRecord,
  type ChatLogRecord,
  type CreateTransactionInput,
  type GoalRecord,
  type StoredTransaction,
} from '../../finz/lib/storage.ts';
import { ChatView } from './ChatView';
import { DashboardView } from './DashboardView';
import { SettingsView } from './SettingsView';
import { TransactionsView } from './TransactionsView';
import { todayLabel } from './format';
import { Icon, type IconName } from './ui';
import { USER_ID, USER_NAME } from './user';
import './finz.css';

export type ViewId = 'beranda' | 'chat' | 'transaksi' | 'pengaturan';

const NAV: Array<{ id: ViewId; label: string; icon: IconName }> = [
  { id: 'beranda', label: 'Beranda', icon: 'home' },
  { id: 'chat', label: 'Chat AI', icon: 'chat' },
  { id: 'transaksi', label: 'Transaksi', icon: 'list' },
  { id: 'pengaturan', label: 'Pengaturan', icon: 'settings' },
];

const TITLES: Record<ViewId, string> = {
  beranda: 'Ringkasan',
  chat: 'Chat Finz',
  transaksi: 'Transaksi',
  pengaturan: 'Pengaturan',
};

export default function FinzApp() {
  const deviceStorage = useMemo(() => createFinzStorage(), []);
  // Offline parser only; language-model calls always go through the Cloudflare Worker.
  const deviceAssistant = useMemo(() => createLocalFinzResponder(), []);
  const [session, setSession] = useState<FinzCloudSession | null>(null);
  const [view, setView] = useState<ViewId>('beranda');
  const [transactions, setTransactions] = useState<StoredTransaction[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [logs, setLogs] = useState<ChatLogRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const storage = session?.storage ?? deviceStorage;
  const userId = session?.userId ?? USER_ID;
  const assistant = session?.assistant ?? deviceAssistant;
  const cloudEnabled = session?.mode === 'cloud';
  const executor = useMemo(() => createFinzToolExecutor({ storage, userId }), [storage, userId]);

  const refresh = useCallback(async () => {
    const [nextTransactions, nextCategories, nextGoals, nextLogs] = await Promise.all([
      storage.listTransactions(userId),
      storage.listCategories(userId),
      storage.listGoals(userId),
      storage.listChatLogs(userId, 100),
    ]);
    setTransactions(nextTransactions);
    setCategories(nextCategories);
    setGoals(nextGoals);
    setLogs(nextLogs);
  }, [storage, userId]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const nextSession = await createFinzCloudSession();
      if (!mounted) return;
      setSession(nextSession);
      try {
        await nextSession.storage.ensureDefaultCategories(nextSession.userId);
        if (mounted) {
          const [nextTransactions, nextCategories, nextGoals, nextLogs] = await Promise.all([
            nextSession.storage.listTransactions(nextSession.userId),
            nextSession.storage.listCategories(nextSession.userId),
            nextSession.storage.listGoals(nextSession.userId),
            nextSession.storage.listChatLogs(nextSession.userId, 100),
          ]);
          setTransactions(nextTransactions);
          setCategories(nextCategories);
          setGoals(nextGoals);
          setLogs(nextLogs);
        }
      } catch {
        if (mounted) setToast('Sebagian data belum bisa dimuat. Coba muat ulang halaman.');
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [view]);

  const deleteTransaction = useCallback(
    async (transaction: StoredTransaction) => {
      try {
        const removed = await storage.deleteTransaction(userId, transaction.id);
        await refresh();
        setToast(removed ? 'Transaksi dihapus' : 'Transaksi tidak ditemukan');
      } catch (error) {
        setToast(error instanceof Error ? error.message : 'Gagal menghapus transaksi');
      }
    },
    [storage, userId, refresh],
  );

  const createManualTransaction = useCallback(
    async (transaction: CreateTransactionInput) => {
      await storage.createTransactions(userId, [transaction]);
      await refresh();
      setToast('Transaksi berhasil disimpan');
    },
    [storage, userId, refresh],
  );

  const analysis = useMemo(() => calculateFinancialAnalysis(transactions, 'this_month'), [transactions]);
  const assistantLabel = cloudEnabled ? 'AI Finz aktif' : 'Mode perangkat';
  const accountName = session?.account?.displayName || session?.account?.email?.split('@')[0] || (session?.account?.isAnonymous ? 'Tamu' : USER_NAME);

  return (
    <div className="finz">
      <aside className="finz-nav">
        <div className="finz-brand">
          <span className="finz-logo">F</span>
          <div>
            <b>Finz</b>
            <small>Keuangan pribadi</small>
          </div>
        </div>

        <nav className="finz-nav-links" aria-label="Navigasi Finz">
          {NAV.map((item) => (
            <button key={item.id} type="button" className="finz-nav-link" aria-current={view === item.id ? 'page' : undefined} onClick={() => setView(item.id)}>
              <Icon name={item.icon} size={19} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="finz-nav-note">
          <span className="finz-nav-note-icon">
            <Icon name="spark" size={16} />
          </span>
          <p>{session?.statusMessage ?? 'Menyiapkan ruang keuanganmu…'}</p>
        </div>

        <div className="finz-nav-bottom">
          <div className="finz-nav-user">
            <span>{accountName.slice(0, 1).toUpperCase()}</span>
            <div>
              <b>{accountName}</b>
              <small>{assistantLabel}</small>
            </div>
          </div>
        </div>
      </aside>

      <div className="finz-body">
        <header className="finz-top">
          <div>
            <b>{TITLES[view]}</b>
            <small>{todayLabel()}</small>
          </div>
          <div className="finz-top-actions">
            <button type="button" className={`finz-ai-badge${cloudEnabled ? '' : ' offline'}`} onClick={() => setView('pengaturan')}>
              <span />
              {assistantLabel}
            </button>
          </div>
        </header>

        <main className="finz-main" ref={mainRef} data-view={view}>
          {!ready ? (
            <div className="finz-loading">
              <span />
              Menyiapkan data keuanganmu…
            </div>
          ) : view === 'beranda' ? (
            <DashboardView transactions={transactions} categories={categories} goals={goals} cloudEnabled={cloudEnabled} onNavigate={setView} />
          ) : view === 'chat' ? (
            <ChatView
              storage={storage}
              userId={userId}
              agent={assistant}
              executor={executor}
              cloudEnabled={cloudEnabled}
              logs={logs}
              transactions={transactions}
              categories={categories}
              analysis={analysis}
              refresh={refresh}
              onNavigate={setView}
              onToast={setToast}
            />
          ) : view === 'transaksi' ? (
            <TransactionsView transactions={transactions} onCreate={createManualTransaction} onDelete={deleteTransaction} onNavigate={setView} />
          ) : (
            <SettingsView
              cloudEnabled={cloudEnabled}
              statusMessage={session?.statusMessage ?? ''}
              account={session?.account ?? null}
              auth={session?.auth ?? null}
              onToast={setToast}
            />
          )}
        </main>
      </div>

      <nav className="finz-tabbar" aria-label="Navigasi utama">
        {NAV.map((item) => (
          <button key={item.id} type="button" aria-current={view === item.id ? 'page' : undefined} onClick={() => setView(item.id)}>
            <Icon name={item.icon} size={20} />
            <small>{item.label}</small>
          </button>
        ))}
      </nav>

      {toast && (
        <div className="finz-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
