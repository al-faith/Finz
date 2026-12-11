import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { compressReceiptImage, type CompressedReceipt } from '../ai/image-compress';
import {
  buildFinancialContext,
  canUndoWithinWindow,
  planToolCalls,
  type PlannedActionBatch,
  type PlannedOperation,
} from '../ai/sen-tools';
import { askSenWorker, isSenConfigured, SenWorkerError } from '../ai/worker-client';
import { nextSenDock, type SenDockEvent, type SenDockMode } from '../app/dock-state';
import type { AppRoute } from '../app/router';
import type { FinanceRepository, FinanceSnapshot } from '../data/repository';
import { formatDateShort, formatMoney, getGreeting } from '../design/format';
import { Icon, type IconName } from '../components/Icon';
import { Grid, Row, Stack } from '../components/layout';
import { SettingsButton } from '../components/PageHeader';
import { SenDock } from '../components/SenDock';
import { Sheet } from '../components/Sheet';

const CAPABILITIES: Array<{
  id: string;
  title: string;
  copy: string;
  icon: IconName;
  tone: 'kunyit' | 'indigo' | 'soga' | 'bata';
  route?: AppRoute;
}> = [
  { id: 'catat', title: 'Catat transaksi', copy: 'Catat pengeluaran atau pemasukan.', icon: 'plus', tone: 'kunyit' },
  { id: 'tanya', title: 'Tanya keuanganmu', copy: 'Lihat pola dan kebiasaanmu.', icon: 'chart', tone: 'indigo' },
  { id: 'rencana', title: 'Rencana tabungan', copy: 'Hitung setoran dan proyeksi.', icon: 'target', tone: 'soga', route: 'savings' },
  { id: 'ringkasan', title: 'Ringkasan', copy: 'Rangkuman kondisi keuanganmu.', icon: 'note', tone: 'bata', route: 'home' },
];

interface ExecutedItem {
  kind: 'add_transaction' | 'delete_transaction' | 'deposit_goal' | 'withdraw_goal' | 'create_goal' | 'create_wallet';
  summary: string;
  amount?: number;
  transactionId?: string;
  actionLogId?: string;
  undone?: boolean;
}

interface SenMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  createdAt: string;
  error?: boolean;
  warnings?: string[];
  pendingPlan?: PlannedActionBatch;
  pendingStatus?: 'waiting' | 'confirmed' | 'cancelled';
  executed?: ExecutedItem[];
}

function describeOperation(op: PlannedOperation): string {
  if (op.kind === 'add_transaction') {
    if (op.input.type === 'transfer') {
      return `Transfer ${formatMoney(op.input.amount)} (${op.walletName} → ${op.toWalletName ?? 'Dompet'}) · ${formatDateShort(op.input.date)}`;
    }
    const sign = op.input.type === 'income' ? '+' : '-';
    return `${op.input.description} (${sign}${formatMoney(op.input.amount)}) · ${op.categoryName ?? 'Kategori'} · ${op.walletName} · ${formatDateShort(op.input.date)}`;
  }
  if (op.kind === 'delete_transaction') {
    return `Hapus "${op.transaction.title}" (${formatMoney(op.transaction.amount)}) · ${op.walletName}`;
  }
  if (op.kind === 'deposit_goal') {
    return `Setor ${formatMoney(op.input.amount)} ke ${op.goalName} dari ${op.walletName}`;
  }
  if (op.kind === 'withdraw_goal') {
    return `Tarik ${formatMoney(op.input.amount)} dari ${op.goalName} ke ${op.walletName}`;
  }
  if (op.kind === 'create_wallet') {
    const balanceNote = op.input.openingBalance > 0
      ? ` · saldo awal ${formatMoney(op.input.openingBalance)}`
      : '';
    return `Dompet baru "${op.input.name}" (${op.input.type}${balanceNote})`;
  }
  return `Target baru "${op.input.name}" (${formatMoney(op.input.targetAmount)})`;
}

export function SenScreen({
  data,
  repository,
  keyboardOpen,
  onNavigate,
  onCatat,
  onSettings,
  onNotify,
}: {
  data: FinanceSnapshot;
  repository: FinanceRepository | null;
  keyboardOpen: boolean;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onSettings: () => void;
  onNotify: (message: string, actionLabel?: string, onAction?: () => void) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState<SenDockMode>('chat');
  const [draft, setDraft] = useState('');
  const [receipt, setReceipt] = useState<CompressedReceipt | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [messages, setMessages] = useState<SenMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const actions = repository?.actions;
  const aiActive = repository?.mode === 'cloud' && Boolean(actions) && isSenConfigured();
  const hasConsent = Boolean(data.profile.aiConsentAt);
  const needsConsent = aiActive && !hasConsent;

  const handleDockEvent = useCallback((event: SenDockEvent) => {
    setDock((current) => nextSenDock(current, event));
  }, []);

  useEffect(() => {
    if (keyboardOpen) {
      setDock((current) => nextSenDock(current, 'keyboard-open'));
    }
  }, [keyboardOpen]);

  useEffect(() => {
    if (!aiActive || !hasConsent || !actions?.listChatLogs) return;
    let active = true;
    actions.listChatLogs().then(
      (logs) => {
        if (!active) return;
        setMessages(logs.map((entry) => ({
          id: entry.id,
          sender: entry.sender,
          text: entry.messageText,
          createdAt: entry.createdAt,
          executed: Array.isArray(entry.widgetPayload?.executed)
            ? (entry.widgetPayload.executed as ExecutedItem[])
            : undefined,
        })));
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [actions, aiActive, hasConsent]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messages.length === 0) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  async function acceptConsent() {
    if (!actions?.grantAiConsent) return;
    setConsentBusy(true);
    try {
      await actions.grantAiConsent();
      onNotify('Sen siap digunakan.');
    } catch {
      onNotify('Persetujuan belum bisa disimpan. Coba lagi.');
    } finally {
      setConsentBusy(false);
    }
  }

  async function executeOperations(operations: readonly PlannedOperation[]): Promise<ExecutedItem[]> {
    if (!actions) return [];
    const executed: ExecutedItem[] = [];

    for (const op of operations) {
      if (op.kind === 'add_transaction') {
        const txId = await actions.createTransaction(op.input);
        const summary = describeOperation(op);
        const logId = await actions.recordAiAction?.({
          entity: 'transaction',
          operation: op.input.type === 'transfer' ? 'transfer' : 'create',
          summary,
          before: [],
          after: [{ id: txId, ...op.input }],
          kind: 'apply',
          originActionId: null,
        }).catch(() => undefined);
        executed.push({
          kind: 'add_transaction',
          summary,
          amount: op.input.amount,
          transactionId: txId,
          actionLogId: logId,
        });
      } else if (op.kind === 'delete_transaction') {
        await actions.softDeleteTransaction(op.transaction.id);
        const summary = describeOperation(op);
        const logId = await actions.recordAiAction?.({
          entity: 'transaction',
          operation: 'delete',
          summary,
          before: [{ id: op.transaction.id, title: op.transaction.title, amount: op.transaction.amount }],
          after: [],
          kind: 'apply',
          originActionId: null,
        }).catch(() => undefined);
        executed.push({
          kind: 'delete_transaction',
          summary,
          amount: op.transaction.amount,
          transactionId: op.transaction.id,
          actionLogId: logId,
        });
      } else if (op.kind === 'deposit_goal') {
        const txId = await actions.depositToGoal(op.input);
        const summary = describeOperation(op);
        const logId = await actions.recordAiAction?.({
          entity: 'goal',
          operation: 'transfer',
          summary,
          before: [],
          after: [{ id: txId, ...op.input }],
          kind: 'apply',
          originActionId: null,
        }).catch(() => undefined);
        executed.push({
          kind: 'deposit_goal',
          summary,
          amount: op.input.amount,
          transactionId: txId,
          actionLogId: logId,
        });
      } else if (op.kind === 'withdraw_goal') {
        const txId = await actions.withdrawFromGoal(op.input);
        const summary = describeOperation(op);
        const logId = await actions.recordAiAction?.({
          entity: 'goal',
          operation: 'transfer',
          summary,
          before: [],
          after: [{ id: txId, ...op.input }],
          kind: 'apply',
          originActionId: null,
        }).catch(() => undefined);
        executed.push({
          kind: 'withdraw_goal',
          summary,
          amount: op.input.amount,
          transactionId: txId,
          actionLogId: logId,
        });
      } else if (op.kind === 'create_goal') {
        await actions.createGoal(op.input);
        const summary = describeOperation(op);
        const logId = await actions.recordAiAction?.({
          entity: 'goal',
          operation: 'create',
          summary,
          before: [],
          after: [{ ...op.input }],
          kind: 'apply',
          originActionId: null,
        }).catch(() => undefined);
        executed.push({
          kind: 'create_goal',
          summary,
          amount: op.input.targetAmount,
          actionLogId: logId,
        });
      } else if (op.kind === 'create_wallet') {
        await actions.createWallet(op.input);
        const summary = describeOperation(op);
        const logId = await actions.recordAiAction?.({
          entity: 'wallet',
          operation: 'create',
          summary,
          before: [],
          after: [{ ...op.input }],
          kind: 'apply',
          originActionId: null,
        }).catch(() => undefined);
        executed.push({
          kind: 'create_wallet',
          summary,
          amount: op.input.openingBalance,
          actionLogId: logId,
        });
      }
    }

    return executed;
  }

  async function handleUndo(messageId: string, index: number, item: ExecutedItem) {
    if (!actions || !item.transactionId || item.undone) return;
    try {
      if (item.kind === 'delete_transaction') {
        await actions.restoreTransaction(item.transactionId);
      } else {
        await actions.softDeleteTransaction(item.transactionId);
      }
      await actions.recordAiAction?.({
        entity: item.kind === 'deposit_goal' || item.kind === 'withdraw_goal' ? 'goal' : 'transaction',
        operation: item.kind === 'delete_transaction' ? 'create' : 'delete',
        summary: `Urungkan: ${item.summary}`,
        before: [{ id: item.transactionId }],
        after: [],
        kind: 'undo',
        originActionId: item.actionLogId ?? null,
      }).catch(() => undefined);

      setMessages((prev) => prev.map((msg) => {
        if (msg.id !== messageId || !msg.executed) return msg;
        const nextExecuted = msg.executed.map((entry, idx) => (idx === index ? { ...entry, undone: true } : entry));
        return { ...msg, executed: nextExecuted };
      }));
      onNotify('Aksi Sen diurungkan.');
    } catch {
      onNotify('Aksi belum bisa diurungkan. Coba lagi.');
    }
  }

  async function handleConfirmPlan(messageId: string, plan: PlannedActionBatch) {
    if (!actions || busy) return;
    setBusy(true);
    try {
      const executed = await executeOperations(plan.operations);
      setMessages((prev) => prev.map((msg) => (
        msg.id === messageId
          ? { ...msg, pendingStatus: 'confirmed', executed }
          : msg
      )));
      if (executed.length > 0) {
        void actions.appendChatLog?.({
          sender: 'ai',
          messageText: `Dikonfirmasi: ${executed.map((e) => e.summary).join('; ')}`,
          attachedWidgetType: 'transaction_card',
          widgetPayload: { executed },
        }).catch(() => undefined);
        onNotify('Tersimpan');
      }
    } catch {
      onNotify('Sebagian aksi gagal dijalankan. Periksa datamu dan coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  function handleCancelPlan(messageId: string) {
    setMessages((prev) => prev.map((msg) => (
      msg.id === messageId ? { ...msg, pendingStatus: 'cancelled' } : msg
    )));
    onNotify('Aksi dibatalkan.');
  }

  async function handleClearHistory() {
    if (!actions?.clearChatLogs || busy) return;
    try {
      await actions.clearChatLogs();
      setMessages([]);
      onNotify('Riwayat chat dihapus.');
    } catch {
      onNotify('Riwayat chat belum bisa dihapus.');
    }
  }

  async function handleSelectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCompressing(true);
    try {
      const compressed = await compressReceiptImage(file);
      setReceipt(compressed);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Foto struk belum bisa diproses.');
    } finally {
      setCompressing(false);
    }
  }

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
    const attached = receipt;
    if ((!text && !attached) || busy || compressing) return;

    if (!aiActive) {
      onNotify('Sen belum aktif. Pakai Catat manual dulu ya.');
      return;
    }
    if (!hasConsent) {
      onNotify('Setujui dulu catatan privasi Sen di layar ini.');
      return;
    }

    const displayText = attached
      ? text ? `[Foto struk] ${text}` : '[Foto struk] Tolong baca struk ini.'
      : text;

    const nowIso = new Date().toISOString();
    const userMessage: SenMessage = {
      id: `local_u_${Date.now()}`,
      sender: 'user',
      text: displayText,
      createdAt: nowIso,
    };

    const historyTurns = messages.slice(-10).map((item) => ({
      sender: item.sender,
      messageText: item.text,
    }));

    setDraft('');
    setReceipt(null);
    setMessages((prev) => [...prev, userMessage]);
    setBusy(true);
    void actions?.appendChatLog?.({
      sender: 'user',
      messageText: displayText,
      attachedWidgetType: 'none',
      widgetPayload: null,
    }).catch(() => undefined);

    try {
      const reply = await askSenWorker({
        message: text,
        imageBase64: attached?.base64,
        conversation: historyTurns,
        financialContext: buildFinancialContext(data),
      });

      const plan = planToolCalls(reply.toolCalls, data, {
        forceConfirm: Boolean(attached),
        forceConfirmReason: 'Periksa hasil pembacaan foto struk sebelum disimpan.',
      });
      let executed: ExecutedItem[] | undefined;
      let pendingPlan: PlannedActionBatch | undefined;
      let pendingStatus: SenMessage['pendingStatus'];

      if (plan.operations.length > 0) {
        if (plan.mode === 'auto') {
          try {
            executed = await executeOperations(plan.operations);
            if (executed.length > 0) {
              const first = executed[0];
              if (first.transactionId) {
                onNotify('Tersimpan', 'Urungkan', () => {
                  void handleUndo(`local_a_${Date.now()}`, 0, first);
                });
              } else {
                onNotify('Tersimpan');
              }
            }
          } catch {
            plan.warnings.push('Aksi gagal disimpan ke akunmu. Coba lagi atau pakai Catat manual.');
          }
        } else {
          pendingPlan = plan;
          pendingStatus = 'waiting';
        }
      }

      const aiMessage: SenMessage = {
        id: `local_a_${Date.now()}`,
        sender: 'ai',
        text: reply.message,
        createdAt: new Date().toISOString(),
        warnings: plan.warnings.length ? plan.warnings : undefined,
        pendingPlan,
        pendingStatus,
        executed,
      };
      setMessages((prev) => [...prev, aiMessage]);

      void actions?.appendChatLog?.({
        sender: 'ai',
        messageText: reply.message,
        attachedWidgetType: executed?.length ? 'transaction_card' : 'none',
        widgetPayload: executed?.length ? { executed } : null,
      }).catch(() => undefined);
    } catch (error) {
      const message = error instanceof SenWorkerError
        ? error.message
        : 'Sen sedang tidak bisa merespons. Coba lagi atau catat manual dulu ya.';
      setMessages((prev) => [...prev, {
        id: `local_err_${Date.now()}`,
        sender: 'ai',
        text: message,
        createdAt: new Date().toISOString(),
        error: true,
      }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack className="fz-screen fz-sen-screen">
      <Row as="header" className="fz-sen-header" justify="space-between" gap={4}>
        <Row className="fz-sen-identity" gap={2}>
          <img
            className="fz-sen-logo"
            src="/icons/sen-logo.png?v=1"
            alt="Sen"
            width={36}
            height={36}
          />
          <Stack className="fz-sen-identity-copy" gap={1}>
            <strong>Sen</strong>
            <span className="fz-sen-presence">
              <i className={`fz-sen-presence-dot${aiActive ? ' fz-sen-presence-dot-ready' : ''}`} />
              {aiActive ? 'Siap' : 'Belum aktif'}
            </span>
          </Stack>
        </Row>
        <Row gap={2}>
          <button
            className="fz-icon-button"
            type="button"
            aria-label="Info privasi Sen"
            onClick={() => setPrivacyOpen(true)}
          >
            <Icon name="info" size={18} />
          </button>
          {aiActive && messages.length > 0 && (
            <button
              className="fz-icon-button"
              type="button"
              aria-label="Hapus riwayat chat"
              onClick={() => void handleClearHistory()}
            >
              <Icon name="trash" size={18} />
            </button>
          )}
          <SettingsButton onClick={onSettings} />
        </Row>
      </Row>

      {!aiActive && (
        <Row className="fz-sen-status" gap={2}>
          <span className="fz-sen-status-dot" />
          <p>Sen belum aktif. Pesanmu tidak dikirim ke AI.</p>
          <button className="fz-sen-status-action" type="button" onClick={onCatat}>Catat manual</button>
        </Row>
      )}

      <div ref={scrollRef} className="fz-sen-messages" tabIndex={0} aria-label="Area percakapan Sen">
        {needsConsent ? (
          <Stack as="section" className="fz-card fz-sen-consent" gap={4}>
            <Row gap={3} align="center">
              <span className="fz-goal-icon"><Icon name="shield" size={20} /></span>
              <Stack gap={1}>
                <p className="fz-eyebrow">Privasi AI</p>
                <h1 className="fz-section-title">Sebelum ngobrol dengan Sen</h1>
              </Stack>
            </Row>
            <p className="fz-settings-copy">
              Saat kamu memakai Sen, pesanmu, ringkasan keuangan yang relevan, dan foto struk (ketika fitur foto
              tersedia) akan dikirim ke Google Gemini melalui server Finz. Di paket gratis Gemini, data dapat dipakai
              Google untuk perbaikan produk.
            </p>
            <p className="fz-settings-copy">
              Sen hanya bertindak sesuai perintahmu. Riwayat chat disimpan di akunmu dan bisa dihapus kapan saja.
            </p>
            <Stack gap={2}>
              <button
                className="fz-primary-button"
                type="button"
                disabled={consentBusy}
                onClick={() => void acceptConsent()}
              >
                {consentBusy ? 'Menyimpan...' : 'Saya mengerti, mulai pakai Sen'}
              </button>
              <button className="fz-secondary-button" type="button" onClick={onCatat}>
                Catat manual saja
              </button>
            </Stack>
          </Stack>
        ) : messages.length === 0 ? (
          <Stack as="section" className="fz-sen-empty" gap={6}>
            <Stack className="fz-sen-intro" gap={2}>
              <p className="fz-eyebrow">{getGreeting()}</p>
              <h1 className="fz-display">Halo, {data.profile.displayName}.</h1>
              <p className="fz-sen-lede">
                {aiActive
                  ? 'Ceritakan transaksimu atau tanya kondisi keuanganmu langsung di bawah.'
                  : 'Pilih salah satu untuk mulai mencatat atau melihat keuanganmu.'}
              </p>
            </Stack>

            <Grid className="fz-capability-grid" gap={3}>
              {CAPABILITIES.map((item) => (
                <button
                  key={item.id}
                  className="fz-capability-card"
                  data-tone={item.tone}
                  type="button"
                  onClick={() => {
                    if (item.id === 'catat') {
                      onCatat();
                      return;
                    }
                    if (item.id === 'tanya') {
                      setDock('chat');
                      window.requestAnimationFrame(() => inputRef.current?.focus());
                      return;
                    }
                    if (item.route) {
                      onNavigate(item.route);
                    }
                  }}
                >
                  <span className="fz-capability-icon"><Icon name={item.icon} size={18} /></span>
                  <Stack className="fz-capability-copy" gap={1}>
                    <strong>{item.title}</strong>
                    <small>{item.copy}</small>
                  </Stack>
                </button>
              ))}
            </Grid>
          </Stack>
        ) : (
          <Stack className="fz-chat-thread" gap={3}>
            {messages.map((msg) => (
              <Stack
                key={msg.id}
                className={`fz-chat-turn fz-chat-turn-${msg.sender}`}
                gap={2}
              >
                <div className={`fz-chat-bubble fz-chat-bubble-${msg.sender}${msg.error ? ' fz-chat-bubble-error' : ''}`}>
                  <p>{msg.text}</p>
                  {msg.error && (
                    <button className="fz-sen-status-action" type="button" onClick={onCatat}>
                      Catat manual
                    </button>
                  )}
                </div>

                {msg.warnings?.map((warning, idx) => (
                  <p key={idx} className="fz-form-notice">{warning}</p>
                ))}

                {msg.pendingPlan && msg.pendingStatus === 'waiting' && (
                  <Stack className="fz-card fz-ai-action-card" gap={3}>
                    <Stack gap={1}>
                      <p className="fz-eyebrow">Perlu konfirmasi</p>
                      <strong className="fz-ai-action-title">{msg.pendingPlan.reason}</strong>
                    </Stack>
                    <Stack className="fz-ai-action-list" gap={2}>
                      {msg.pendingPlan.operations.map((op, idx) => (
                        <div key={idx} className="fz-ai-action-row">
                          <span>{describeOperation(op)}</span>
                        </div>
                      ))}
                    </Stack>
                    <Row gap={2}>
                      <button
                        className="fz-primary-button fz-grow"
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirmPlan(msg.id, msg.pendingPlan!)}
                      >
                        Konfirmasi
                      </button>
                      <button
                        className="fz-secondary-button fz-grow"
                        type="button"
                        disabled={busy}
                        onClick={() => handleCancelPlan(msg.id)}
                      >
                        Batal
                      </button>
                    </Row>
                  </Stack>
                )}

                {msg.pendingStatus === 'cancelled' && (
                  <p className="fz-muted-small">Aksi dibatalkan. Tidak ada data yang diubah.</p>
                )}

                {msg.executed && msg.executed.length > 0 && (
                  <Stack className="fz-card fz-ai-action-card" gap={2}>
                    <p className="fz-eyebrow">Tercatat oleh Sen</p>
                    {msg.executed.map((item, idx) => {
                      const canUndo = Boolean(item.transactionId)
                        && !item.undone
                        && canUndoWithinWindow(msg.createdAt);
                      return (
                        <Row key={idx} className="fz-ai-result-row" justify="space-between" gap={3}>
                          <span className={item.undone ? 'fz-ai-undone' : undefined}>
                            {item.summary}
                            {item.undone ? ' (Diurungkan)' : ''}
                          </span>
                          {canUndo && (
                            <button
                              className="fz-text-button"
                              type="button"
                              onClick={() => void handleUndo(msg.id, idx, item)}
                            >
                              Urungkan
                            </button>
                          )}
                        </Row>
                      );
                    })}
                  </Stack>
                )}
              </Stack>
            ))}

            {busy && (
              <div className="fz-chat-turn fz-chat-turn-ai">
                <div className="fz-chat-bubble fz-chat-bubble-ai fz-chat-typing" role="status">
                  <span className="fz-typing-dots" aria-hidden="true"><i /><i /><i /></span>
                  <span>Sen sedang berpikir...</span>
                </div>
              </div>
            )}
          </Stack>
        )}
      </div>

      <div className="fz-sen-dock">
        <SenDock
          dock={dock}
          onEvent={handleDockEvent}
          onNavigate={onNavigate}
          onCatat={onCatat}
          note={
            receipt ? (
              <Row className="fz-receipt-preview" justify="space-between" align="center" gap={2}>
                <Row align="center" gap={2}>
                  <img className="fz-receipt-thumb" src={receipt.previewDataUrl} alt="Pratinjau struk" />
                  <Stack gap={1}>
                    <strong>Foto struk siap dikirim</strong>
                    <small>{Math.max(1, Math.round(receipt.bytes / 1024))} KB · tidak disimpan</small>
                  </Stack>
                </Row>
                <button
                  className="fz-icon-button"
                  type="button"
                  aria-label="Hapus foto struk"
                  onClick={() => setReceipt(null)}
                >
                  <Icon name="close" size={16} />
                </button>
              </Row>
            ) : undefined
          }
        >
          <form
            className={`fz-sen-composer-form${aiActive && hasConsent ? ' has-camera' : ''}`}
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage(draft);
            }}
          >
            {aiActive && hasConsent && (
              <>
                <input
                  ref={fileInputRef}
                  className="fz-visually-hidden"
                  type="file"
                  accept="image/*"
                  aria-label="Unggah foto struk"
                  onChange={(event) => void handleSelectPhoto(event)}
                />
                <button
                  className="fz-camera-button"
                  type="button"
                  disabled={busy || compressing}
                  aria-label="Foto struk"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Icon name="camera" size={19} />
                </button>
              </>
            )}
            <input
              ref={inputRef}
              value={draft}
              disabled={busy || needsConsent}
              onChange={(event) => setDraft(event.target.value)}
              aria-label="Pesan untuk Sen"
              placeholder={
                needsConsent
                  ? 'Setujui privasi dulu...'
                  : receipt
                    ? 'Catatan (opsional)...'
                    : 'Tanya atau catat...'
              }
            />
            <button
              className="fz-send-button"
              type="submit"
              disabled={busy || compressing || needsConsent}
              aria-label="Kirim pesan"
            >
              <Icon name="send" size={18} />
            </button>
          </form>
        </SenDock>
      </div>

      {privacyOpen && (
        <Sheet onClose={() => setPrivacyOpen(false)} labelledBy="fz-sen-privacy-title">
          {(close) => (
            <>
              <div className="fz-sheet-handle" aria-hidden="true" />
              <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
                <Stack gap={1}>
                  <p className="fz-eyebrow">Privasi AI</p>
                  <h2 className="fz-display" id="fz-sen-privacy-title">Tentang Sen</h2>
                </Stack>
                <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
                  <Icon name="close" size={20} />
                </button>
              </Row>
              <Stack className="fz-sheet-body" gap={3}>
                <p className="fz-settings-copy">
                  Sen hanya membahas keuangan pribadi dan panduan pemakaian Finz. Saat kamu mengirim pesan atau foto struk, data diproses melalui Google Gemini (pada paket gratis, Google dapat memakai data untuk perbaikan produk).
                </p>
                <p className="fz-settings-copy">
                  Foto struk hanya dibaca sekali dan tidak disimpan di server. Semua aksi sensitif (hapus, massal, tarik tabungan, dan baca struk) selalu meminta konfirmasimu dulu.
                </p>
              </Stack>
              <Stack as="footer" className="fz-sheet-footer">
                <button className="fz-primary-button" type="button" onClick={() => close()}>
                  Mengerti
                </button>
              </Stack>
            </>
          )}
        </Sheet>
      )}
    </Stack>
  );
}
