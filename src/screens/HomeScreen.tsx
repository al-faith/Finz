import type { FinanceSnapshot } from '../data/repository';
import { periodSummary } from '../data/v2/money.ts';
import { amountFontClass, getGreeting, formatMoney, formatMonthYear } from '../design/format';
import { summarizeSavings } from '../domain/savings';
import { PageHeader } from '../components/PageHeader';
import { TransactionRow } from '../components/TransactionRow';
import { Icon } from '../components/Icon';
import { Progress } from '../components/ui';
import { Grid, Row, Stack } from '../components/layout';
import type { AppRoute } from '../app/router';

export function HomeScreen({
  data,
  monthTruncated = false,
  onNavigate,
  onCatat,
  onSettings,
  onAddWallet,
  onManageWallets,
}: {
  data: FinanceSnapshot;
  monthTruncated?: boolean;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onSettings: () => void;
  onAddWallet: () => void;
  onManageWallets: () => void;
}) {
  const newAccount = data.wallets.length === 0 && data.transactions.length === 0;
  if (newAccount) {
    const checklist = [
      { done: data.wallets.length > 0, title: 'Tambah dompet pertama', detail: 'Tunai, rekening, atau e-wallet.' },
      { done: data.transactions.length > 0, title: 'Catat transaksi pertama', detail: 'Cukup nominal dan kategori.' },
      { done: data.savingsGoals.length > 0, title: 'Buat target tabungan', detail: 'Tentukan tujuan dan tenggatnya.' },
    ];
    const completed = checklist.filter((item) => item.done).length;
    const activeIndex = checklist.findIndex((item) => !item.done);

    return (
      <Stack className="fz-screen fz-home fz-new-account">
        <PageHeader
          eyebrow="Akun baru"
          title="Mulai dari satu langkah kecil."
          onOpenSettings={onSettings}
        />

        <Stack as="section" className="fz-card fz-onboarding-card" gap={3}>
          <Row className="fz-onboarding-meta">
            <span>{completed} dari 3 selesai</span>
            <span>± 2 menit</span>
          </Row>
          <Progress value={(completed / 3) * 100} label={`Progres onboarding ${completed} dari 3`} />
          <p className="fz-onboarding-copy">
            Tiga langkah ini cukup untuk membuat Finz terasa berguna sejak hari pertama.
          </p>
          <Stack className="fz-checklist">
            {checklist.map((item, index) => (
              <Row
                className="fz-check-item"
                data-active={index === activeIndex}
                data-done={item.done}
                gap={3}
                key={item.title}
              >
                <span className="fz-check-mark">
                  {item.done ? <Icon name="check" size={16} /> : index + 1}
                </span>
                <Stack gap={1}>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </Stack>
                {!item.done && <Icon name="chevron-right" size={18} />}
              </Row>
            ))}
          </Stack>
          <button className="fz-primary-button fz-onboarding-add" type="button" onClick={onAddWallet}>
            Tambah dompet <Icon name="plus" size={18} />
          </button>
        </Stack>

        <Row as="section" className="fz-soft-note" align="flex-start" gap={3}>
          <span className="fz-note-icon"><Icon name="chat" size={18} /></span>
          <Stack className="fz-soft-note-copy" gap={1}>
            <strong>Belum perlu mengisi apa pun</strong>
            <p>Finz akan menampilkan ringkasan setelah ada transaksi pertama.</p>
          </Stack>
        </Row>
      </Stack>
    );
  }

  const { income, expense, cashFlow, complete } = periodSummary(data.transactions, monthTruncated, data.today);
  const balance = data.wallets.reduce((total, wallet) => total + wallet.balance, 0);
  const balanceIncomeText = formatMoney(income);
  const balanceExpenseText = formatMoney(expense);
  const incomeText = `+${balanceIncomeText}`;
  const expenseText = `-${balanceExpenseText}`;
  const savings = summarizeSavings(data.savingsGoals, data.today);
  const hasSavingsTargets = savings.activeCount > 0;
  const budget = data.budgets[0];
  const budgetProgress = budget ? Math.min(100, Math.round((budget.spent / budget.limit) * 100)) : 0;
  const recent = data.transactions.slice(0, 4);

  return (
    <Stack className="fz-screen fz-home">
      <PageHeader
        eyebrow={getGreeting()}
        title={`Halo, ${data.profile.displayName}.`}
        description="Ini ringkasan keuanganmu hari ini."
        onOpenSettings={onSettings}
      />

      <Grid className="fz-home-grid">
        <Stack className="fz-home-main">
          <Stack as="section" className="fz-balance-card fz-number-card fz-home-balance" gap={3}>
            <Row className="fz-card-top">
              <span className="fz-balance-eyebrow">Saldo tersedia</span>
              <button className="fz-wallet-pill-button" type="button" onClick={onManageWallets}>
                <Icon name="wallet" size={14} /> {data.wallets.length} dompet
              </button>
            </Row>
            <Stack className="fz-balance-hero" gap={2}>
              <p className="fz-card-amount">{formatMoney(balance)}</p>
              {hasSavingsTargets && savings.totalCollected > 0 && (
                <span className="fz-balance-savings-pill">
                  <Icon name="target" size={13} />
                  <span>Di tabungan</span>
                  <strong>{formatMoney(savings.totalCollected)}</strong>
                </span>
              )}
            </Stack>
            <Grid className="fz-balance-chambers" gap={2}>
              <Stack className="fz-balance-chamber fz-balance-chamber-income" gap={1}>
                <span className="fz-balance-chamber-label">
                  <Icon name="arrow-down" size={13} /> Masuk bulan ini
                </span>
                <strong className={`fz-balance-chamber-value ${amountFontClass(incomeText)}`}>{incomeText}</strong>
              </Stack>
              <Stack className="fz-balance-chamber fz-balance-chamber-expense" gap={1}>
                <span className="fz-balance-chamber-label">
                  <Icon name="arrow-up" size={13} /> Keluar bulan ini
                </span>
                <strong className={`fz-balance-chamber-value ${amountFontClass(expenseText)}`}>{expenseText}</strong>
              </Stack>
            </Grid>
          </Stack>

          <Grid className="fz-quick-actions fz-home-quick" gap={3}>
            <button className="fz-action-card fz-action-card-catat" type="button" onClick={onCatat}>
              <span className="fz-icon-tile fz-icon-tile-soga"><Icon name="plus" size={20} /></span>
              <span><strong>Catat transaksi</strong><small>Form manual</small></span>
            </button>
            <button className="fz-action-card fz-action-card-sen" type="button" onClick={() => onNavigate('sen')}>
              <img className="fz-sen-action-logo" src="/icons/sen-logo.png?v=1" alt="" width={40} height={40} />
              <span><strong>Tanya Sen</strong><small>Bahas keuanganmu</small></span>
            </button>
          </Grid>

          <Stack as="section" className="fz-card fz-recent-card fz-home-recent" gap={2}>
            <Row className="fz-section-head" align="flex-start" justify="space-between">
              <Stack gap={1}><p className="fz-eyebrow">Terbaru</p><h2 className="fz-section-title">Transaksi terakhir</h2></Stack>
              <button className="fz-text-button" type="button" onClick={() => onNavigate('transactions')}>Lihat semua</button>
            </Row>
            <Stack className="fz-tx-list">
              {recent.map((transaction) => (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  category={data.categories.find((item) => item.id === transaction.categoryId)}
                  wallet={data.wallets.find((item) => item.id === transaction.walletId)}
                />
              ))}
            </Stack>
          </Stack>
        </Stack>

        <Stack as="aside" className="fz-home-side">
          {budget && (
            <Stack as="section" className="fz-card fz-number-card fz-home-budget" gap={2}>
              <Row className="fz-card-top">
                <span className="fz-card-label">Anggaran bulan ini</span>
                <span className="fz-percent-pill">{budgetProgress}%</span>
              </Row>
              <h2 className="fz-card-title">{budget.name}</h2>
              <Row className="fz-card-figure" align="baseline" gap={2}>
                <p className="fz-card-amount">{formatMoney(budget.spent)}</p>
                <span className="fz-card-support">dari {formatMoney(budget.limit)}</span>
              </Row>
              <Progress value={budgetProgress} label={`${budget.name} ${budgetProgress}%`} />
              <Row className="fz-card-bottom">
                <span>Sisa {formatMoney(Math.max(0, budget.limit - budget.spent))}</span>
              </Row>
            </Stack>
          )}

          <a
            className="fz-card fz-number-card fz-savings-snapshot fz-home-savings"
            href="/app/tabungan"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('savings');
            }}
          >
            <Stack gap={2}>
              <Row className="fz-card-top">
                <span className="fz-card-label">Tabungan</span>
                {hasSavingsTargets && <span className="fz-percent-pill">{savings.progress}%</span>}
              </Row>
              {hasSavingsTargets ? (
                <>
                  <h2 className="fz-card-title">{savings.activeCount} target aktif</h2>
                  <Row className="fz-card-figure" align="baseline" gap={2}>
                    <p className="fz-card-amount">{formatMoney(savings.totalCollected)}</p>
                    <span className="fz-card-support">dari {formatMoney(savings.totalTarget)}</span>
                  </Row>
                  <Progress value={savings.progress} label={`Tabungan ${savings.progress}%`} />
                </>
              ) : (
                <>
                  <h2 className="fz-card-title">Belum ada target</h2>
                  <p className="fz-card-support">Tentukan tujuan dan mulai sisihkan.</p>
                </>
              )}
              <Row className="fz-card-bottom">
                <span className="fz-card-link">
                  {hasSavingsTargets ? 'Buka rencana tabungan' : 'Buat target pertama'}
                  <Icon name="chevron-right" size={16} />
                </span>
              </Row>
            </Stack>
          </a>

          <Stack as="section" className="fz-card fz-number-card fz-home-month" gap={2}>
            <Row className="fz-card-top">
              <span className="fz-card-label">Bulan ini</span>
              <span className="fz-card-meta">{formatMonthYear(data.today)}</span>
            </Row>
            <h2 className="fz-card-title">Ringkasan arus kas</h2>
            <Stack gap={2}>
              <Row className="fz-month-row" justify="space-between" gap={3}>
                <span>Pemasukan</span>
                <strong className={`fz-amount-income ${amountFontClass(incomeText)}`}>{incomeText}</strong>
              </Row>
              <Row className="fz-month-row" justify="space-between" gap={3}>
                <span>Pengeluaran</span>
                <strong className={`fz-amount-expense ${amountFontClass(expenseText)}`}>{expenseText}</strong>
              </Row>
              <Row className="fz-month-row fz-month-row-total" justify="space-between" gap={3}>
                <span>Selisih</span>
                <strong>{formatMoney(cashFlow)}</strong>
              </Row>
              {!complete && (
                <p className="fz-form-notice">
                  Bulan ini punya lebih dari 1.000 transaksi; sebagian angka belum lengkap.
                </p>
              )}
            </Stack>
          </Stack>
        </Stack>
      </Grid>
    </Stack>
  );
}
