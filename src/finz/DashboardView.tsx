import { calculateFinancialAnalysis, type FinzChartWidget } from '../../finz/lib/ai-tools.ts';
import type { CategoryRecord, GoalRecord, StoredTransaction } from '../../finz/lib/storage.ts';
import { formatDate, formatRupiah, monthKey, monthName, todayKey, todayLabel } from './format';
import { EmptyState, Icon, PageHeading, ProgressBar } from './ui';
import { ChartCard } from './widgets';
import type { ViewId } from './FinzApp';

export function DashboardView({
  transactions,
  categories,
  goals,
  cloudEnabled,
  onNavigate,
}: {
  transactions: StoredTransaction[];
  categories: CategoryRecord[];
  goals: GoalRecord[];
  cloudEnabled: boolean;
  onNavigate: (view: ViewId) => void;
}) {
  const analysis = calculateFinancialAnalysis(transactions, 'this_month');
  const currentMonth = monthKey(todayKey());
  const recent = [...transactions].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id).slice(0, 5);

  const months: string[] = [];
  const now = new Date();
  for (let index = 5; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    months.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
  }
  const monthly = months.map((month) => ({
    income: transactions.filter((item) => item.type === 'income' && monthKey(item.occurredAt) === month).reduce((sum, item) => sum + item.amount, 0),
    expense: transactions.filter((item) => item.type === 'expense' && monthKey(item.occurredAt) === month).reduce((sum, item) => sum + item.amount, 0),
  }));
  const cashflow: FinzChartWidget = {
    widgetType: 'chart',
    chartType: 'bar',
    metric: 'cash_flow',
    title: 'Arus kas 6 bulan',
    labels: months.map((month) => monthName(month).split(' ')[0]!.slice(0, 3)),
    datasets: [
      { label: 'Pemasukan', values: monthly.map((item) => item.income), type: 'income' },
      { label: 'Pengeluaran', values: monthly.map((item) => item.expense), type: 'expense' },
    ],
  };

  const categoryChart: FinzChartWidget | null = analysis.categorySpending.length
    ? {
        widgetType: 'chart',
        chartType: 'pie',
        metric: 'category_spending',
        title: 'Pengeluaran per kategori',
        labels: analysis.categorySpending.map((item) => item.category),
        datasets: [{ label: 'Pengeluaran', values: analysis.categorySpending.map((item) => item.amount), type: 'expense' }],
      }
    : null;

  const budgets = categories
    .filter((category) => category.monthlyBudgetLimit !== null && category.monthlyBudgetLimit > 0)
    .map((category) => {
      const spent = transactions
        .filter((item) => item.type === 'expense' && item.category === category.name && monthKey(item.occurredAt) === currentMonth)
        .reduce((sum, item) => sum + item.amount, 0);
      return { category, spent, limit: category.monthlyBudgetLimit ?? 0, percent: Math.round((spent / (category.monthlyBudgetLimit ?? 1)) * 100) };
    })
    .sort((a, b) => b.percent - a.percent);

  const totalSavingsRate = analysis.savingsRate;

  return (
    <div className="finz-page">
      <PageHeading
        kicker={todayLabel()}
        title="Halo, Fenty"
        subtitle="Ini ringkasan keuanganmu bulan ini. Finz siap membantu mencatat dan merencanakan."
        action={
          <button type="button" className="finz-btn" onClick={() => onNavigate('chat')}>
            <Icon name="chat" size={18} /> Chat dengan Finz
          </button>
        }
      />

      {!cloudEnabled && (
        <div className="finz-banner">
          <span className="finz-banner-icon">
            <Icon name="spark" size={18} />
          </span>
          <p>
            Finz masih memakai bantuan perangkat. AI bawaan dan sinkronisasi data akan aktif otomatis setelah layanan Finz terhubung—tanpa API key dari kamu.
          </p>
          <button type="button" className="finz-btn ghost small" onClick={() => onNavigate('pengaturan')}>
            Lihat status layanan
          </button>
        </div>
      )}

      <section className="finz-hero">
        <div className="finz-hero-main">
          <span className="finz-hero-label">Saldo tersedia</span>
          <strong>{formatRupiah(analysis.totalBalance)}</strong>
          <p>
            Dana aman sampai akhir bulan <b>{formatRupiah(analysis.safeSpendableAmount)}</b>
          </p>
          <div className="finz-hero-actions">
            <button type="button" className="finz-btn light" onClick={() => onNavigate('chat')}>
              <Icon name="plus" size={16} /> Catat transaksi
            </button>
            <button type="button" className="finz-btn ghost-light" onClick={() => onNavigate('transaksi')}>
              Lihat riwayat
            </button>
          </div>
        </div>
        <div className="finz-hero-side">
          <div>
            <small>Pemasukan</small>
            <b>{formatRupiah(analysis.income)}</b>
          </div>
          <div>
            <small>Pengeluaran</small>
            <b>{formatRupiah(analysis.expense)}</b>
          </div>
          <div>
            <small>Arus kas bersih</small>
            <b data-tone={analysis.netCashFlow >= 0 ? 'green' : 'red'}>{formatRupiah(analysis.netCashFlow)}</b>
          </div>
        </div>
      </section>

      <section className="finz-stats">
        <StatCard icon="wallet" label="Rasio tabungan" value={totalSavingsRate === null ? '—' : `${totalSavingsRate}%`} note="dari pemasukan bulan ini" />
        <StatCard icon="chart" label="Rata-rata harian" value={formatRupiah(analysis.averageDailyExpense)} note="pengeluaran per hari" />
        <StatCard icon="spark" label="Proyeksi bulan ini" value={formatRupiah(analysis.projectedMonthlyExpense)} note={`${analysis.daysRemainingInMonth} hari tersisa`} />
      </section>

      <div className="finz-dash-grid">
        <div className="finz-stack">
          <ChartCard data={cashflow} />
          {categoryChart ? <ChartCard data={categoryChart} /> : <EmptyState icon="chart" title="Belum ada pengeluaran" body="Chart kategori muncul setelah kamu mencatat pengeluaran." />}
        </div>

        <div className="finz-stack">
          <section className="finz-widget">
            <div className="finz-widget-head">
              <strong>Anggaran bulan ini</strong>
              <button type="button" className="finz-link" onClick={() => onNavigate('chat')}>
                Atur via chat
              </button>
            </div>
            {budgets.length ? (
              <div className="finz-budget-list">
                {budgets.slice(0, 4).map(({ category, spent, limit, percent }) => (
                  <div key={category.id} className="finz-budget-row">
                    <div className="finz-budget-top">
                      <span>
                        {category.name}
                        <small>
                          {formatRupiah(spent)} dari {formatRupiah(limit)}
                        </small>
                      </span>
                      <b data-tone={percent > 100 ? 'red' : percent > 80 ? 'amber' : 'green'}>{percent}%</b>
                    </div>
                    <ProgressBar value={percent} tone={percent > 100 ? 'red' : percent > 80 ? 'amber' : 'green'} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon="wallet" title="Belum ada anggaran" body="Minta Finz mengatur batas anggaran per kategori lewat chat." />
            )}
          </section>

          <section className="finz-widget">
            <div className="finz-widget-head">
              <strong>Target tabungan</strong>
              <span className="finz-widget-note">{goals.length} target</span>
            </div>
            {goals.length ? (
              <div className="finz-goal-list">
                {goals.slice(0, 3).map((goal) => {
                  const percent = Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));
                  return (
                    <div key={goal.id} className="finz-budget-row">
                      <div className="finz-budget-top">
                        <span>
                          {goal.title}
                          <small>
                            {formatRupiah(goal.currentAmount)} dari {formatRupiah(goal.targetAmount)}
                          </small>
                        </span>
                        <b>{percent}%</b>
                      </div>
                      <ProgressBar value={percent} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState icon="spark" title="Belum ada target" body="Ceritakan target tabunganmu ke Finz untuk mulai menabung terarah." />
            )}
          </section>
        </div>
      </div>

      <section className="finz-widget">
        <div className="finz-widget-head">
          <strong>Transaksi terbaru</strong>
          <button type="button" className="finz-link" onClick={() => onNavigate('transaksi')}>
            Lihat semua
          </button>
        </div>
        {recent.length ? (
          <ul className="finz-tx-list">
            {recent.map((transaction) => (
              <li key={transaction.id}>
                <span className="finz-tx-icon">{transaction.description.slice(0, 1).toUpperCase()}</span>
                <div>
                  <strong>{transaction.description}</strong>
                  <small>
                    {formatDate(transaction.occurredAt)} · {transaction.category} · {transaction.payment}
                  </small>
                </div>
                <b data-type={transaction.type}>
                  {transaction.type === 'income' ? '+' : '−'}
                  {formatRupiah(transaction.amount)}
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="list" title="Belum ada transaksi" body="Mulai dengan menulis “Tadi beli kopi 25rb pakai QRIS” di chat Finz." />
        )}
      </section>
    </div>
  );
}

function StatCard({ icon, label, value, note }: { icon: 'wallet' | 'chart' | 'spark'; label: string; value: string; note: string }) {
  return (
    <div className="finz-stat">
      <span className="finz-stat-icon">
        <Icon name={icon} size={18} />
      </span>
      <small>{label}</small>
      <b>{value}</b>
      <p>{note}</p>
    </div>
  );
}
