import { useEffect, useRef, useState } from 'react';
import type { FinzResponder, FinzToolCall, FinzToolExecutor } from '../../finz/lib/ai-agent.ts';
import { loadFinancialContext, type FinancialAnalysis, type TransactionMutationResult } from '../../finz/lib/ai-tools.ts';
import type {
  AttachedWidgetType,
  CategoryRecord,
  ChatLogRecord,
  FinzStorageAdapter,
  StoredTransaction,
} from '../../finz/lib/storage.ts';
import { formatDate, formatRupiah, monthKey, todayKey } from './format';
import { Icon, PageHeading, ProgressBar } from './ui';
import { PendingDeleteCard, WidgetPayloadView } from './widgets';
import type { ViewId } from './FinzApp';

type DeleteCall = Extract<FinzToolCall, { name: 'update_or_delete_transaction' }>;

interface PendingDelete {
  call: DeleteCall;
  transaction: StoredTransaction;
}

const QUICK_PROMPTS = [
  'Tadi beli kopi 25rb pakai QRIS',
  'Ringkasan pengeluaran bulan ini',
  'Buat grafik pengeluaran per kategori',
  'Kasih saran hemat bulan ini',
];

function isConfirmationResult(value: unknown): value is TransactionMutationResult {
  return Boolean(value) && typeof value === 'object' && (value as { status?: unknown }).status === 'confirmation_required';
}

function isFailedResult(value: unknown): value is TransactionMutationResult {
  return Boolean(value) && typeof value === 'object' && (value as { status?: unknown }).status === 'not_found';
}

function attachedType(results: unknown[]): AttachedWidgetType {
  for (const result of results) {
    if (result && typeof result === 'object' && 'widgetType' in result) {
      const type = (result as { widgetType?: unknown }).widgetType;
      if (type === 'table' || type === 'chart' || type === 'transaction_card') return type;
    }
  }
  return 'none';
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}.${String(date.getMinutes()).padStart(2, '0')}`;
}

export function ChatView({
  storage,
  userId,
  agent,
  executor,
  cloudEnabled,
  logs,
  transactions,
  categories,
  analysis,
  refresh,
  onNavigate,
  onToast,
}: {
  storage: FinzStorageAdapter;
  userId: string;
  agent: FinzResponder;
  executor: FinzToolExecutor;
  cloudEnabled: boolean;
  logs: ChatLogRecord[];
  transactions: StoredTransaction[];
  categories: CategoryRecord[];
  analysis: FinancialAnalysis;
  refresh: () => Promise<void>;
  onNavigate: (view: ViewId) => void;
  onToast: (message: string) => void;
}) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingDeletes, setPendingDeletes] = useState<PendingDelete[]>([]);
  const [undoneActions, setUndoneActions] = useState<Set<string>>(() => new Set());
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [logs.length, pendingDeletes, busy]);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    setBusy(true);
    setPendingDeletes([]);
    setInput('');
    try {
      await storage.appendChatLog(userId, { sender: 'user', messageText: text, attachedWidgetType: 'none', widgetPayload: null });
      await refresh();

      const financialContext = await loadFinancialContext(storage, userId);
      const conversation = await storage.listChatLogs(userId, 20);
      const response = await agent.respond({ message: text, financialContext, conversation });

      const results: unknown[] = [];
      const confirmations: PendingDelete[] = [];
      const failures: string[] = [];
      for (const call of response.toolCalls) {
        try {
          const result = await executor(call);
          results.push(result);
          if (isConfirmationResult(result) && call.name === 'update_or_delete_transaction' && result.transactions?.[0]) {
            confirmations.push({ call, transaction: result.transactions[0] });
          }
          if (isFailedResult(result)) failures.push(result.message);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Perintah belum bisa dijalankan.';
          failures.push(message);
          results.push({ status: 'not_found', message } satisfies TransactionMutationResult);
        }
      }

      let message = response.message;
      if (failures.length) {
        message = failures.length === response.toolCalls.length
          ? `Maaf, belum ada yang bisa kusimpan: ${failures[0]}`
          : `Sebagian aksi belum berhasil: ${failures[0]}`;
      }
      if (confirmations.length) {
        message = failures.length
          ? `Sebagian aksi gagal: ${failures[0]}. Penghapusan lain menunggu konfirmasi dan belum mengubah data.`
          : 'Aku belum menghapus apa pun. Periksa pratinjau di bawah lalu konfirmasi kalau sudah yakin.';
      }

      const visibleResults = results.filter((result) => !isConfirmationResult(result));
      await storage.appendChatLog(userId, {
        sender: 'ai',
        messageText: message,
        attachedWidgetType: attachedType(visibleResults),
        widgetPayload: visibleResults.length ? visibleResults : null,
      });

      setPendingDeletes(confirmations);
      if (response.usedFallback && cloudEnabled) onToast('AI cloud sedang tidak tersedia; Finz memakai bantuan perangkat.');
      await refresh();
    } catch (error) {
      await storage.appendChatLog(userId, {
        sender: 'ai',
        messageText: `Maaf, ada kendala saat memproses pesanmu: ${error instanceof Error ? error.message : 'kesalahan tidak dikenal'}. Coba lagi, ya.`,
        attachedWidgetType: 'none',
        widgetPayload: null,
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const confirmPending = async () => {
    if (!pendingDeletes.length || busy) return;
    setBusy(true);
    const results: unknown[] = [];
    const failures: string[] = [];
    try {
      let deletedCount = 0;
      for (const pending of pendingDeletes) {
        try {
          const result = await executor.confirm(pending.call, pending.transaction.id);
          results.push(result);
          if (isFailedResult(result)) {
            failures.push(result.message);
          } else {
            deletedCount += 1;
          }
        } catch (error) {
          failures.push(error instanceof Error ? error.message : 'Penghapusan belum bisa dijalankan.');
        }
      }
      await storage.appendChatLog(userId, {
        sender: 'ai',
        messageText: failures.length
          ? `Ada yang belum berhasil dihapus: ${failures[0]}${deletedCount ? ` ${deletedCount} transaksi lain sudah dihapus dan bisa diurungkan.` : ''}`
          : `${deletedCount} transaksi dihapus. Kamu bisa mengurungkannya lewat tombol Urungkan.`,
        attachedWidgetType: results.length ? 'transaction_card' : 'none',
        widgetPayload: results.length ? results : null,
      });
      setPendingDeletes([]);
      onToast(failures.length ? 'Sebagian penghapusan gagal' : 'Transaksi dihapus');
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const cancelPending = async () => {
    if (busy) return;
    setPendingDeletes([]);
    await storage.appendChatLog(userId, {
      sender: 'ai',
      messageText: 'Baik, penghapusan dibatalkan dan tidak ada data yang berubah.',
      attachedWidgetType: 'none',
      widgetPayload: null,
    });
    await refresh();
  };

  const undoAction = async (actionId: string) => {
    try {
      const result = await executor.undo(actionId);
      if (result.status === 'undone') {
        setUndoneActions((current) => new Set(current).add(actionId));
        onToast(result.message);
        await refresh();
        return;
      }
      onToast(result.message);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Aksi belum bisa diurungkan.');
    }
  };

  const currentMonth = monthKey(todayKey());
  const budgetCategories = categories.filter((category) => (category.monthlyBudgetLimit ?? 0) > 0);
  const totalBudget = budgetCategories.reduce((sum, category) => sum + (category.monthlyBudgetLimit ?? 0), 0);
  const spent = transactions
    .filter((item) => item.type === 'expense' && monthKey(item.occurredAt) === currentMonth)
    .reduce((sum, item) => sum + item.amount, 0);
  const budgetPercent = totalBudget > 0 ? Math.round((spent / totalBudget) * 100) : 0;
  const recent = [...transactions].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id).slice(0, 4);
  const providerLabel = cloudEnabled ? 'AI Finz' : 'Bantuan perangkat';

  return (
    <div className="finz-page finz-chat-page">
      <PageHeading
        kicker="Asisten keuangan pribadi"
        title="Chat dengan Finz"
        subtitle="Tulis transaksi atau tanya soal keuanganmu. Finz mencatat, menghitung, dan menyiapkan tabel maupun grafik."
        action={
          <button type="button" className={`finz-ai-badge${cloudEnabled ? '' : ' offline'}`} onClick={() => onNavigate('pengaturan')}>
            <span />
            AI: {providerLabel}
          </button>
        }
      />

      <div className="finz-chat-layout">
        <section className="finz-chat-card">
          <div className="finz-chat-thread" ref={threadRef}>
            {logs.length === 0 && (
              <div className="finz-message ai">
                <span className="finz-avatar">F</span>
                <div className="finz-msg-body">
                  <div className="finz-bubble">
                    <p>Halo, Fenty! Aku Finz, teman keuanganmu. Ceritakan pemasukan atau pengeluaranmu dengan bahasa sehari-hari.</p>
                    <p>
                      Saat ini dana amanmu <b>{formatRupiah(analysis.safeSpendableAmount)}</b> sampai akhir bulan. Mau mulai dari mana?
                    </p>
                  </div>
                </div>
              </div>
            )}

            {logs.map((log) => (
              <div key={log.id} className={`finz-message ${log.sender}`}>
                {log.sender === 'ai' && <span className="finz-avatar">F</span>}
                <div className="finz-msg-body">
                  <div className="finz-bubble">
                    <p>{log.messageText}</p>
                    <time>{timeLabel(log.timestamp)}</time>
                  </div>
                  {log.widgetPayload ? (
                    <div className="finz-msg-widgets">
                      <WidgetPayloadView payload={log.widgetPayload} onUndo={(actionId) => void undoAction(actionId)} undoneActions={undoneActions} />
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {pendingDeletes.length > 0 && (
              <div className="finz-message ai">
                <span className="finz-avatar">F</span>
                <div className="finz-msg-body">
                  <PendingDeleteCard rows={pendingDeletes.map((pending) => pending.transaction)} busy={busy} onConfirm={confirmPending} onCancel={cancelPending} />
                </div>
              </div>
            )}

            {busy && (
              <div className="finz-message ai">
                <span className="finz-avatar">F</span>
                <div className="finz-msg-body">
                  <div className="finz-bubble finz-typing">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="finz-composer-wrap">
            <div className="finz-quick">
              {QUICK_PROMPTS.map((prompt) => (
                <button key={prompt} type="button" onClick={() => void send(prompt)} disabled={busy}>
                  {prompt}
                </button>
              ))}
            </div>
            <form
              className="finz-composer"
              onSubmit={(event) => {
                event.preventDefault();
                void send(input);
              }}
            >
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Tulis transaksi atau tanya soal keuanganmu…"
                aria-label="Pesan untuk Finz"
                disabled={busy}
              />
              <button type="submit" aria-label="Kirim pesan" disabled={busy || !input.trim()}>
                <Icon name="send" size={19} />
              </button>
            </form>
            <p className="finz-helper">Contoh: “Tadi beli kopi 25rb pakai QRIS, terus dapat gaji 5jt”.</p>
          </div>
        </section>

        <aside className="finz-chat-aside">
          <section className="finz-balance-mini">
            <span>Saldo tersedia</span>
            <strong>{formatRupiah(analysis.totalBalance)}</strong>
            <div>
              <span>
                Masuk <b>{formatRupiah(analysis.income)}</b>
              </span>
              <span>
                Keluar <b>{formatRupiah(analysis.expense)}</b>
              </span>
            </div>
          </section>

          <section className="finz-widget compact">
            <div className="finz-widget-head">
              <strong>Anggaran bulan ini</strong>
              <span className="finz-widget-note">{budgetPercent}%</span>
            </div>
            <ProgressBar value={budgetPercent} tone={budgetPercent > 100 ? 'red' : budgetPercent > 80 ? 'amber' : 'green'} />
            <p className="finz-widget-foot">
              {totalBudget > 0 ? `${formatRupiah(spent)} terpakai dari ${formatRupiah(totalBudget)}` : 'Belum ada anggaran. Minta Finz mengaturnya lewat chat.'}
            </p>
          </section>

          <section className="finz-widget compact">
            <div className="finz-widget-head">
              <strong>Transaksi terbaru</strong>
              <button type="button" className="finz-link" onClick={() => onNavigate('transaksi')}>
                Semua
              </button>
            </div>
            {recent.length ? (
              <ul className="finz-mini-list">
                {recent.map((transaction) => (
                  <li key={transaction.id}>
                    <div>
                      <strong>{transaction.description}</strong>
                      <small>{formatDate(transaction.occurredAt)}</small>
                    </div>
                    <b data-type={transaction.type}>
                      {transaction.type === 'income' ? '+' : '−'}
                      {formatRupiah(transaction.amount)}
                    </b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="finz-widget-foot">Belum ada transaksi.</p>
            )}
          </section>

          {!cloudEnabled && (
            <button type="button" className="finz-aside-cta" onClick={() => onNavigate('pengaturan')}>
              <Icon name="spark" size={18} />
              <span>
                <b>AI bawaan Finz</b>
                <small>Siap setelah layanan Finz terhubung</small>
              </span>
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
