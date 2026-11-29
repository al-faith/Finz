import type { FinanceSnapshot } from '../data/repository';
import { getGreeting, getInitials, formatMoney } from '../design/format';
import { summarizeSavings } from '../domain/savings';
import { PageHeader } from '../components/PageHeader';
import { TransactionRow } from '../components/TransactionRow';
import { Icon } from '../components/Icon';
import { Progress } from '../components/ui';
import type { AppRoute } from '../app/router';

export function HomeScreen({
  data,
  onNavigate,
  onCatat,
  onSettings,
}: {
  data: FinanceSnapshot;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onSettings: () => void;
}) {
  const month = data.today.slice(0, 7);
  const monthTransactions = data.transactions.filter((item) => item.date.startsWith(month));
  const income = monthTransactions.filter((item) => item.type === 'income').reduce((total, item) => total + item.amount, 0);
  const expense = monthTransactions.filter((item) => item.type === 'expense').reduce((total, item) => total + item.amount, 0);
  const balance = data.wallets.reduce((total, wallet) => total + wallet.balance, 0);
  const savings = summarizeSavings(data.savingsGoals, data.today);
  const budget = data.budgets[0];
  const budgetProgress = budget ? Math.min(100, Math.round((budget.spent / budget.limit) * 100)) : 0;
  const recent = data.transactions.slice(0, 4);
  const initials = getInitials(data.profile.displayName);

  return (
    <div className="fz-screen fz-home">
      <PageHeader
        eyebrow={getGreeting()}
        title={`Halo, ${data.profile.displayName}.`}
        description="Ini ringkasan keuanganmu hari ini."
        initials={initials}
        onOpenSettings={onSettings}
      />

      <section className="fz-balance-card fz-number-card">
        <div className="fz-card-top">
          <span className="fz-card-label">Saldo tersedia</span>
          <span className="fz-card-meta">{data.wallets.length} dompet</span>
        </div>
        <div className="fz-card-figure">
          <p className="fz-card-amount">{formatMoney(balance)}</p>
          <span className="fz-card-support">Di tabungan {formatMoney(savings.totalCollected)}</span>
        </div>
        <div className="fz-card-bottom fz-balance-foot">
          <span><i className="fz-dot fz-dot-income" /> Masuk bulan ini <strong>{formatMoney(income)}</strong></span>
          <span><i className="fz-dot fz-dot-expense" /> Keluar <strong>{formatMoney(expense)}</strong></span>
        </div>
      </section>

      <div className="fz-quick-actions">
        <button className="fz-action-card" type="button" onClick={onCatat}>
          <span className="fz-icon-tile fz-icon-tile-kunyit"><Icon name="plus" size={20} /></span>
          <span><strong>Catat transaksi</strong><small>Form manual</small></span>
        </button>
        <button className="fz-action-card" type="button" onClick={() => onNavigate('sen')}>
          <span className="fz-icon-tile fz-icon-tile-soga"><Icon name="chat" size={20} /></span>
          <span><strong>Tanya Sen</strong><small>Bahas keuanganmu</small></span>
        </button>
      </div>

      <div className="fz-home-grid">
        <section className="fz-card fz-recent-card">
          <div className="fz-section-head">
            <div><p className="fz-eyebrow">Terbaru</p><h2 className="fz-section-title">Transaksi terakhir</h2></div>
            <button className="fz-text-button" type="button" onClick={() => onNavigate('transactions')}>Lihat semua</button>
          </div>
          <div className="fz-tx-list">
            {recent.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                category={data.categories.find((item) => item.id === transaction.categoryId)}
                wallet={data.wallets.find((item) => item.id === transaction.walletId)}
              />
            ))}
          </div>
        </section>

        <aside className="fz-home-side">
          {budget && (
            <section className="fz-card fz-number-card">
              <div className="fz-card-top">
                <span className="fz-card-label">Anggaran bulan ini</span>
                <span className="fz-percent-pill">{budgetProgress}%</span>
              </div>
              <h2 className="fz-card-title">{budget.name}</h2>
              <div className="fz-card-figure">
                <p className="fz-card-amount">{formatMoney(budget.spent)}</p>
                <span className="fz-card-support">dari {formatMoney(budget.limit)}</span>
              </div>
              <Progress value={budgetProgress} label={`${budget.name} ${budgetProgress}%`} />
              <div className="fz-card-bottom">
                <span>Sisa {formatMoney(Math.max(0, budget.limit - budget.spent))}</span>
              </div>
            </section>
          )}

          <a
            className="fz-card fz-number-card fz-savings-snapshot"
            href="/app/tabungan"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('savings');
            }}
          >
            <div className="fz-card-top">
              <span className="fz-card-label">Tabungan</span>
              <span className="fz-percent-pill">{savings.progress}%</span>
            </div>
            <h2 className="fz-card-title">{savings.activeCount} target aktif</h2>
            <div className="fz-card-figure">
              <p className="fz-card-amount">{formatMoney(savings.totalCollected)}</p>
              <span className="fz-card-support">dari {formatMoney(savings.totalTarget)}</span>
            </div>
            <Progress value={savings.progress} label={`Tabungan ${savings.progress}%`} />
            <div className="fz-card-bottom">
              <span className="fz-card-link">Buka rencana tabungan <Icon name="chevron-right" size={16} /></span>
            </div>
          </a>
        </aside>
      </div>
    </div>
  );
}
