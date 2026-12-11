import { useState } from 'react';

import { useSavingsHabits } from '../app/useSavingsHabits';
import { AmountKeypad } from '../components/AmountKeypad';
import { DatePicker } from '../components/DatePicker';
import { Icon, type IconName } from '../components/Icon';
import { Grid, Row, Stack } from '../components/layout';
import { PageHeader } from '../components/PageHeader';
import { Sheet } from '../components/Sheet';
import { Progress } from '../components/ui';
import { WalletSelect } from '../components/WalletSelect';
import { shiftDate } from '../design/dates';
import { formatDateShort, formatMoney, formatMonthYear } from '../design/format';
import type {
  FinanceActions,
  FinanceRepository,
  FinanceSnapshot,
  Transaction,
  Wallet,
} from '../data/repository';
import {
  calculateSavingsGoal,
  suggestedMonthly,
  summarizeSavings,
  totalDepositsToPockets,
  validateGoalInput,
  validateTransferToGoal,
  type SavingsGoal,
  type SavingsStatus,
} from '../domain/savings';

type Notify = (message: string, actionLabel?: string, onAction?: () => void) => void;

function statusIcon(status: SavingsStatus): IconName {
  if (status === 'Di jalur') return 'check';
  if (status === 'Agak terlambat') return 'calendar';
  if (status === 'tanpa-proyeksi') return 'info';
  return 'help';
}

function statusTone(status: SavingsStatus): 'good' | 'warn' | 'late' | 'neutral' {
  if (status === 'Di jalur') return 'good';
  if (status === 'Agak terlambat') return 'warn';
  if (status === 'Terlambat') return 'late';
  return 'neutral';
}

function statusLabel(status: SavingsStatus): string {
  return status === 'tanpa-proyeksi' ? 'Belum ada riwayat' : status;
}

function addMonths(value: string, months: number): string {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1 + months, day);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface DepositRow {
  id: string;
  date: string;
  amount: number;
  direction: 'masuk' | 'keluar';
}

function recentDeposits(goal: SavingsGoal, items: readonly Transaction[]): DepositRow[] {
  const pocket = goal.pocketWalletId;
  if (!pocket) return [];
  return items
    .filter((item) => item.type === 'transfer' && (item.toWalletId === pocket || item.walletId === pocket))
    .map((item) => ({
      id: item.id,
      date: item.date,
      amount: item.amount,
      direction: item.toWalletId === pocket ? 'masuk' as const : 'keluar' as const,
    }))
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 5);
}

export function SavingsScreen({
  data,
  repository,
  onSettings,
  onAddWallet,
  onNotify,
}: {
  data: FinanceSnapshot;
  repository: FinanceRepository | null;
  onSettings: () => void;
  onAddWallet: () => void;
  onNotify: Notify;
}) {
  const actions = repository?.actions;
  const activeGoals = data.savingsGoals.filter((goal) => (goal.status ?? 'active') === 'active');
  const habitsState = useSavingsHabits(repository, activeGoals, data.today);
  const goals = activeGoals.map((goal) => ({
    ...goal,
    monthlyHabit: goal.pocketWalletId
      ? habitsState.habits[goal.id] ?? goal.monthlyHabit
      : goal.monthlyHabit,
  }));
  const summary = summarizeSavings(goals, data.today);
  const [detailGoalId, setDetailGoalId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [transfer, setTransfer] = useState<{ goalId: string; direction: 'deposit' | 'withdraw' } | null>(null);
  const [confirm, setConfirm] = useState<{ goalId: string; action: 'completed' | 'cancelled' | 'delete' } | null>(null);

  const detailGoal = goals.find((goal) => goal.id === detailGoalId) ?? null;
  const transferGoal = goals.find((goal) => goal.id === transfer?.goalId) ?? null;
  const confirmGoal = goals.find((goal) => goal.id === confirm?.goalId) ?? null;

  const pocketIds = new Set(goals.map((goal) => goal.pocketWalletId).filter(Boolean) as string[]);
  const depositsLast30 = totalDepositsToPockets(
    habitsState.items,
    pocketIds,
    shiftDate(data.today, -29),
    data.today,
  );

  const totalRemaining = Math.max(0, summary.totalTarget - summary.totalCollected);
  const onTrackCount = summary.rows.filter(({ metrics }) => metrics.status === 'Di jalur').length;
  const needCatchUpCount = summary.rows.filter(
    ({ metrics }) => metrics.status === 'Agak terlambat' || metrics.status === 'Terlambat',
  ).length;

  function openCreate() {
    setCreateOpen(true);
  }

  function openTransfer(goalId: string, direction: 'deposit' | 'withdraw') {
    if (!actions) {
      onNotify('Mode demo: data tidak disimpan.');
      return;
    }
    setTransfer({ goalId, direction });
  }

  return (
    <Stack className="fz-screen fz-savings-screen">
      <PageHeader
        eyebrow="Rencana"
        title="Tabungan"
        description="Pantau progres dan atur setoran targetmu."
        onOpenSettings={onSettings}
      />

      {activeGoals.length === 0 ? (
        <Stack className="fz-card fz-savings-empty" gap={4}>
          <span className="fz-goal-icon fz-goal-icon-lg"><Icon name="target" size={24} /></span>
          <Stack gap={1} className="fz-savings-empty-copy">
            <h2 className="fz-section-title">Belum ada target tabungan</h2>
            <p className="fz-muted-small">
              Mulai dari satu target kecil. Setiap target punya kantong tabungan terpisah dan bisa disetor kapan saja.
            </p>
          </Stack>
          <button className="fz-primary-button fz-summary-action" type="button" onClick={openCreate}>
            <Icon name="plus" size={18} /> Buat target pertama
          </button>
        </Stack>
      ) : (
        <div className="fz-savings-layout">
          <Stack as="section" className="fz-savings-summary-card fz-number-card fz-savings-summary-area" gap={3}>
            <Row className="fz-card-top">
              <span className="fz-balance-eyebrow">Total di tabungan</span>
              <span className="fz-percent-pill">{summary.progress}%</span>
            </Row>
            <Stack gap={1}>
              <Row className="fz-card-figure" align="baseline" gap={2}>
                <p className="fz-card-amount fz-savings-hero-amount">{formatMoney(summary.totalCollected)}</p>
                <span className="fz-card-support">dari {formatMoney(summary.totalTarget)}</span>
              </Row>
              <span className="fz-card-support">{summary.activeCount} target aktif</span>
            </Stack>
            <Progress value={summary.progress} label={`Total tabungan ${summary.progress}%`} />
            <Grid className="fz-savings-hero-grid" gap={2}>
              <Stack className="fz-savings-hero-cell" gap={1}>
                <span className="fz-card-label">Sisa target</span>
                <strong className="fz-savings-hero-stat">{formatMoney(totalRemaining)}</strong>
              </Stack>
              <Stack className="fz-savings-hero-cell fz-savings-hero-cell-kunyit" gap={1}>
                <span className="fz-card-label">30 hari terakhir</span>
                <strong className="fz-savings-hero-stat">{formatMoney(depositsLast30)}</strong>
              </Stack>
            </Grid>
            <Row className="fz-card-bottom fz-savings-hero-foot" align="center" justify="flex-end">
              <button className="fz-summary-action" type="button" onClick={openCreate}>
                <Icon name="plus" size={16} /> Buat target
              </button>
            </Row>
          </Stack>

          <Stack as="aside" className="fz-card fz-savings-side" gap={4}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Ritme menabung</p>
              <h2 className="fz-section-title">Rencana bulan ini</h2>
            </Stack>
            <Grid className="fz-savings-metric-grid" gap={3}>
              <Stack className="fz-savings-metric-box" gap={1}>
                <span className="fz-muted-small">Disarankan / bulan</span>
                <strong className="fz-side-amount">{formatMoney(summary.suggestedTotal)}</strong>
              </Stack>
              <Stack className="fz-savings-metric-box" gap={1}>
                <span className="fz-muted-small">Setoran 30 hari</span>
                <strong className="fz-side-amount">{formatMoney(depositsLast30)}</strong>
              </Stack>
            </Grid>
            <Stack className="fz-savings-rhythm-note" gap={1}>
              <span className="fz-card-label">Status target</span>
              <p className="fz-settings-copy">
                {needCatchUpCount > 0
                  ? `${onTrackCount} target di jalur, ${needCatchUpCount} target perlu tambahan setoran agar sesuai tenggat.`
                  : onTrackCount > 0
                    ? `${onTrackCount} dari ${summary.activeCount} target berada di jalur.`
                    : 'Tambahkan setoran pertama untuk melihat proyeksi penyelesaian targetmu.'}
              </p>
            </Stack>
            <button className="fz-secondary-button fz-savings-side-cta" type="button" onClick={openCreate}>
              <Icon name="plus" size={16} /> Tambah target baru
            </button>
          </Stack>

          <Stack className="fz-savings-list-area" gap={3} id="rencana-tabungan">
            <Row className="fz-section-head" align="baseline" justify="space-between">
              <Stack gap={1}>
                <p className="fz-eyebrow">Target aktif</p>
                <h2 className="fz-section-title">Daftar target ({summary.activeCount})</h2>
              </Stack>
            </Row>
            {habitsState.failed && (
              <p className="fz-form-notice">Riwayat setoran belum bisa dimuat.</p>
            )}
            {habitsState.loading ? (
              <Stack className="fz-skeleton-list" gap={3}>
                <div className="fz-skeleton-card" aria-hidden="true" />
                <div className="fz-skeleton-card" aria-hidden="true" />
              </Stack>
            ) : (
              <Grid className="fz-goal-list">
                {summary.rows.map(({ goal, metrics }) => (
                  <article className="fz-card fz-goal-card" key={goal.id}>
                    <button
                      type="button"
                      className="fz-goal-button"
                      onClick={() => setDetailGoalId(goal.id)}
                    >
                      <Row className="fz-goal-head" align="flex-start" justify="space-between" gap={3}>
                        <Row className="fz-goal-title-group" align="center" gap={3}>
                          <span className="fz-goal-icon" aria-hidden="true">
                            <Icon name="target" size={18} />
                          </span>
                          <Stack gap={1} className="fz-goal-title-copy">
                            <h2 className="fz-section-title">{goal.name}</h2>
                            <p className="fz-muted-small">
                              {goal.deadline ? formatMonthYear(goal.deadline) : 'Tanpa tenggat'}
                            </p>
                          </Stack>
                        </Row>
                        <span className="fz-status" data-tone={statusTone(metrics.status)}>
                          <Icon name={statusIcon(metrics.status)} size={12} /> {statusLabel(metrics.status)}
                        </span>
                      </Row>

                      <Row className="fz-goal-progress-row" align="baseline" justify="space-between" gap={2}>
                        <Row className="fz-goal-amount" align="baseline" gap={2}>
                          <strong>{formatMoney(goal.collected)}</strong>
                          <small>dari {formatMoney(goal.target)}</small>
                        </Row>
                        <span className="fz-goal-percent-tag">{metrics.progress}%</span>
                      </Row>

                      <Progress value={metrics.progress} label={`${goal.name} ${metrics.progress}%`} />

                      <Grid className="fz-goal-meta-grid" gap={3}>
                        <Stack gap={1}>
                          <small className="fz-muted-small">Sisa</small>
                          <strong className="fz-goal-meta-value">{formatMoney(metrics.remaining)}</strong>
                        </Stack>
                        <Stack gap={1}>
                          <small className="fz-muted-small">
                            {goal.deadline && metrics.suggestedMonthly > 0 ? 'Saran / bulan' : 'Proyeksi'}
                          </small>
                          <strong className="fz-goal-meta-value">
                            {goal.deadline && metrics.suggestedMonthly > 0
                              ? formatMoney(metrics.suggestedMonthly)
                              : metrics.projectedDate
                                ? formatMonthYear(metrics.projectedDate)
                                : 'Fleksibel'}
                          </strong>
                        </Stack>
                      </Grid>
                    </button>

                    <Row className="fz-goal-actions" gap={2}>
                      <button
                        type="button"
                        className="fz-goal-action-primary"
                        onClick={() => openTransfer(goal.id, 'deposit')}
                      >
                        <Icon name="plus" size={16} /> Setor
                      </button>
                      <button
                        type="button"
                        className="fz-goal-action-secondary"
                        onClick={() => setDetailGoalId(goal.id)}
                      >
                        Rincian
                      </button>
                    </Row>
                  </article>
                ))}
              </Grid>
            )}
          </Stack>
        </div>
      )}

      {detailGoal && (
        <GoalDetailSheet
          goal={detailGoal}
          today={data.today}
          deposits={recentDeposits(detailGoal, habitsState.items)}
          onClose={() => setDetailGoalId(null)}
          onDeposit={() => openTransfer(detailGoal.id, 'deposit')}
          onWithdraw={() => openTransfer(detailGoal.id, 'withdraw')}
          onRequestAction={(action) => setConfirm({ goalId: detailGoal.id, action })}
          loadFailed={habitsState.failed}
        />
      )}

      {createOpen && (
        <CreateGoalSheet
          today={data.today}
          actions={actions}
          onClose={() => setCreateOpen(false)}
          onNotify={onNotify}
        />
      )}

      {transferGoal && transfer && (
        <GoalTransferSheet
          goal={transferGoal}
          direction={transfer.direction}
          wallets={data.wallets}
          today={data.today}
          actions={actions}
          onAddWallet={onAddWallet}
          onClose={() => setTransfer(null)}
          onNotify={onNotify}
        />
      )}

      {confirmGoal && confirm && (
        <GoalConfirmSheet
          goal={confirmGoal}
          action={confirm.action}
          actions={actions}
          onClose={() => setConfirm(null)}
          onLeave={() => {
            setDetailGoalId(null);
            setConfirm(null);
          }}
          onNotify={onNotify}
        />
      )}
    </Stack>
  );
}

function GoalDetailSheet({
  goal,
  today,
  deposits,
  onClose,
  onDeposit,
  onWithdraw,
  onRequestAction,
  loadFailed,
}: {
  goal: SavingsGoal;
  today: string;
  deposits: DepositRow[];
  onClose: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  onRequestAction: (action: 'completed' | 'cancelled' | 'delete') => void;
  loadFailed: boolean;
}) {
  const metrics = calculateSavingsGoal(goal, today);
  const hasBalance = goal.collected > 0;

  return (
    <Sheet onClose={onClose} labelledBy="fz-goal-detail-title" panelClassName="fz-sheet-full">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Target tabungan</p>
              <h2 className="fz-display" id="fz-goal-detail-title">{goal.name}</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body fz-goal-detail" gap={4}>
            <Stack gap={1}>
              <p className="fz-goal-percent">{metrics.progress}%</p>
              <Progress value={metrics.progress} label={`${goal.name} ${metrics.progress}%`} />
            </Stack>

            <Grid className="fz-goal-detail-numbers">
              <span><small>Terkumpul</small><strong>{formatMoney(goal.collected)}</strong></span>
              <span><small>Target</small><strong>{formatMoney(goal.target)}</strong></span>
              <span><small>Sisa</small><strong>{formatMoney(metrics.remaining)}</strong></span>
            </Grid>

            <Stack className="fz-goal-projection" gap={1}>
              <span className="fz-muted-small">Proyeksi selesai</span>
              <strong>
                {metrics.projectedDate ? formatMonthYear(metrics.projectedDate) : 'Belum ada proyeksi'}
              </strong>
              <span className="fz-muted-small">
                {goal.deadline ? `Tenggat ${formatMonthYear(goal.deadline)}` : 'Tanpa tenggat'}
              </span>
              <p className="fz-card-note">Proyeksi dihitung dari kebiasaan setoranmu.</p>
              {loadFailed && <p className="fz-form-notice">Riwayat setoran belum bisa dimuat.</p>}
            </Stack>

            {goal.deadline && metrics.suggestedMonthly > 0 && (
              <p className="fz-goal-suggestion">
                Disarankan <strong>{formatMoney(metrics.suggestedMonthly)}</strong>/bulan untuk mencapai tenggat.
              </p>
            )}

            <Stack gap={2}>
              <p className="fz-section-title">Riwayat setoran terakhir</p>
              {deposits.length === 0 ? (
                <p className="fz-muted-small">Belum ada setoran dalam 90 hari terakhir.</p>
              ) : (
                <Stack className="fz-goal-history">
                  {deposits.map((row) => (
                    <Row className="fz-goal-history-row" key={row.id} justify="space-between" align="center" gap={3}>
                      <span className="fz-goal-history-date">{formatDateShort(row.date)}</span>
                      <span className="fz-goal-history-direction">
                        <Icon name={row.direction === 'masuk' ? 'arrow-down' : 'arrow-up'} size={14} />
                        {row.direction === 'masuk' ? 'Setor' : 'Tarik'}
                      </span>
                      <strong>{formatMoney(row.amount)}</strong>
                    </Row>
                  ))}
                </Stack>
              )}
            </Stack>
          </Stack>

          <Stack as="footer" className="fz-sheet-footer fz-goal-footer">
            <Row gap={2}>
              <button className="fz-primary-button fz-grow" type="button" onClick={onDeposit}>Setor</button>
              {hasBalance && (
                <button className="fz-secondary-button fz-grow" type="button" onClick={onWithdraw}>Tarik</button>
              )}
            </Row>
            <Stack className="fz-goal-menu">
              <button type="button" className="fz-goal-menu-item" onClick={() => onRequestAction('completed')}>
                <Icon name="check" size={18} /> Tandai selesai
              </button>
              <button type="button" className="fz-goal-menu-item" onClick={() => onRequestAction('cancelled')}>
                <Icon name="close" size={18} /> Batalkan target
              </button>
              <button type="button" className="fz-goal-menu-item fz-goal-menu-danger" onClick={() => onRequestAction('delete')}>
                <Icon name="trash" size={18} /> Hapus target
              </button>
            </Stack>
          </Stack>
        </>
      )}
    </Sheet>
  );
}

function CreateGoalSheet({
  today,
  actions,
  onClose,
  onNotify,
}: {
  today: string;
  actions?: FinanceActions;
  onClose: () => void;
  onNotify: Notify;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [deadline, setDeadline] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const numeric = Number(amount || '0');
  const preview = deadline ? suggestedMonthly(numeric, today, deadline) : 0;
  const quickOptions = [
    { label: '3 bulan', value: addMonths(today, 3) },
    { label: '6 bulan', value: addMonths(today, 6) },
    { label: '1 tahun', value: addMonths(today, 12) },
  ];

  function submit(close: () => void) {
    if (!actions) {
      setNotice('Mode demo: data tidak disimpan.');
      onNotify('Mode demo: data tidak disimpan.');
      return;
    }
    const input = { name, targetAmount: numeric, deadline };
    const error = validateGoalInput(input, today);
    if (error) {
      setNotice(error);
      return;
    }
    close();
    void actions.createGoal(input).then(
      () => onNotify('Target dibuat.'),
      () => onNotify('Target belum bisa dibuat. Coba lagi.'),
    );
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-goal-create-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Target baru</p>
              <h2 className="fz-display" id="fz-goal-create-title">Buat target</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body fz-form" gap={4}>
            <label className="fz-field">
              <span>Nama target</span>
              <input
                value={name}
                maxLength={80}
                onChange={(event) => {
                  setName(event.target.value);
                  setNotice('');
                }}
                placeholder="Misalnya Dana darurat"
                aria-label="Nama target"
              />
            </label>

            <AmountKeypad
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setNotice('');
              }}
              label="Target"
            />

            <Stack className="fz-field" gap={2}>
              <span>Tenggat (opsional)</span>
              <Row className="fz-chip-row" gap={2}>
                <button
                  type="button"
                  className="fz-chip"
                  aria-pressed={deadline == null}
                  onClick={() => {
                    setDeadline(null);
                    setPickerOpen(false);
                  }}
                >
                  Tanpa tenggat
                </button>
                {quickOptions.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    className="fz-chip"
                    aria-pressed={deadline === option.value}
                    onClick={() => {
                      setDeadline(option.value);
                      setPickerOpen(false);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
                <button
                  type="button"
                  className="fz-chip"
                  aria-pressed={pickerOpen}
                  aria-expanded={pickerOpen}
                  onClick={() => setPickerOpen((open) => !open)}
                >
                  <Icon name="calendar" size={16} /> Pilih tanggal
                </button>
              </Row>
              {deadline && (
                <p className="fz-muted-small">Tenggat {formatMonthYear(deadline)}</p>
              )}
              {pickerOpen && (
                <DatePicker
                  value={deadline ?? today}
                  today={today}
                  allowFuture
                  minDate={today}
                  showQuickChips={false}
                  onChange={(value) => {
                    setDeadline(value);
                    setPickerOpen(false);
                  }}
                />
              )}
            </Stack>

            <p className="fz-goal-preview">
              {preview > 0
                ? <>Disarankan <strong>{formatMoney(preview)}</strong>/bulan</>
                : 'Isi target dan pilih tenggat untuk melihat saran setoran.'}
            </p>

            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="button" onClick={() => submit(close)}>Simpan target</button>
            {!actions && <p className="fz-form-note">Mode demo: data tidak disimpan.</p>}
          </Stack>
        </>
      )}
    </Sheet>
  );
}

function GoalTransferSheet({
  goal,
  direction,
  wallets,
  today,
  actions,
  onAddWallet,
  onClose,
  onNotify,
}: {
  goal: SavingsGoal;
  direction: 'deposit' | 'withdraw';
  wallets: readonly Wallet[];
  today: string;
  actions?: FinanceActions;
  onAddWallet: () => void;
  onClose: () => void;
  onNotify: Notify;
}) {
  const [amount, setAmount] = useState('');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [date, setDate] = useState(today);
  const [notice, setNotice] = useState('');
  const numeric = Number(amount || '0');
  const selected = wallets.find((wallet) => wallet.id === walletId);
  const isDeposit = direction === 'deposit';
  const title = isDeposit ? 'Setor' : 'Tarik';
  const warning = isDeposit
    ? selected && numeric > selected.balance
      ? 'Saldo dompet ini tidak cukup. Setoran tetap bisa disimpan.'
      : ''
    : numeric > goal.collected
      ? 'Nominal melebihi saldo tabungan.'
      : '';

  function submit(close: () => void) {
    if (!actions) {
      setNotice('Mode demo: data tidak disimpan.');
      onNotify('Mode demo: data tidak disimpan.');
      return;
    }
    if (!walletId) {
      setNotice('Pilih dompet dulu.');
      return;
    }
    const error = validateTransferToGoal({
      amount: numeric,
      balance: isDeposit ? selected?.balance ?? 0 : goal.collected,
      direction,
    });
    if (error) {
      setNotice(error);
      return;
    }
    close();
    const write = isDeposit
      ? actions.depositToGoal({ goalId: goal.id, amount: numeric, fromWalletId: walletId, date })
      : actions.withdrawFromGoal({ goalId: goal.id, amount: numeric, toWalletId: walletId, date });
    onNotify('Tersimpan', 'Urungkan', () => {
      void write
        .then((id) => actions.softDeleteTransaction(id))
        .catch(() => onNotify('Transaksi belum bisa diurungkan. Coba lagi.'));
    });
    void write.catch(() => onNotify('Transaksi belum bisa disimpan. Coba lagi.'));
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-goal-transfer-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">{goal.name}</p>
              <h2 className="fz-display" id="fz-goal-transfer-title">{title}</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body fz-form" gap={4}>
            <AmountKeypad
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setNotice('');
              }}
            />
            <WalletSelect
              label={isDeposit ? 'Dari dompet' : 'Ke dompet'}
              value={walletId}
              wallets={[...wallets]}
              onChange={(id) => {
                setWalletId(id);
                setNotice('');
              }}
              onAddWallet={onAddWallet}
            />
            <DatePicker value={date} today={today} onChange={setDate} />
            {warning && <p className="fz-form-warning">{warning}</p>}
            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="button" onClick={() => submit(close)}>{title}</button>
            {!actions && <p className="fz-form-note">Mode demo: data tidak disimpan.</p>}
          </Stack>
        </>
      )}
    </Sheet>
  );
}

function GoalConfirmSheet({
  goal,
  action,
  actions,
  onClose,
  onLeave,
  onNotify,
}: {
  goal: SavingsGoal;
  action: 'completed' | 'cancelled' | 'delete';
  actions?: FinanceActions;
  onClose: () => void;
  onLeave: () => void;
  onNotify: Notify;
}) {
  const [message, setMessage] = useState('');
  const hasBalance = goal.collected > 0;
  const label = action === 'delete' ? 'Hapus target' : action === 'completed' ? 'Tandai selesai' : 'Batalkan target';
  const explanation = action === 'delete'
    ? 'Target dan kantong tabungannya akan dihapus.'
    : action === 'completed'
      ? 'Target akan ditandai selesai dan kantongnya ditutup.'
      : 'Target akan dibatalkan dan kantongnya ditutup.';

  async function run() {
    if (!actions) {
      setMessage('Mode demo: data tidak disimpan.');
      onNotify('Mode demo: data tidak disimpan.');
      return;
    }
    try {
      if (action === 'delete') await actions.deleteGoal(goal.id);
      else await actions.closeGoal(goal.id, action);
      onLeave();
      onNotify(action === 'delete' ? 'Target dihapus.' : action === 'completed' ? 'Target selesai.' : 'Target dibatalkan.');
    } catch (error) {
      if (error instanceof Error && error.name === 'GoalHasBalanceError') {
        setMessage('Kosongkan dulu tabungan ini lewat Tarik.');
      } else {
        setMessage('Target belum bisa diubah. Coba lagi.');
      }
    }
  }

  return (
    <Sheet onClose={onClose} label={label} elevated panelClassName="fz-select-sheet">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">{goal.name}</p>
              <h2 className="fz-display">{label}</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body" gap={3}>
            <p className="fz-settings-copy">{explanation}</p>
            {hasBalance && (
              <p className="fz-form-notice">Kosongkan dulu tabungan ini lewat Tarik.</p>
            )}
            {message && <p className="fz-form-notice">{message}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="button" onClick={() => void run()}>{label}</button>
            <button className="fz-secondary-button" type="button" onClick={() => close()}>Batal</button>
          </Stack>
        </>
      )}
    </Sheet>
  );
}
