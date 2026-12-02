import type { FinanceSnapshot } from '../data/repository';
import { periodSummary } from '../data/v2/money.ts';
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
  onAddWallet,
}: {
  data: FinanceSnapshot;
  onNavigate: (route: AppRoute) => void;
  onCatat: () => void;
  onSettings: () => void;
  onAddWallet: () => void;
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
      <div className="fz-screen fz-home fz-new-account">
        <PageHeader
          eyebrow="Akun baru"
          title="Mulai dari satu langkah kecil."
          initials={getInitials(data.profile.displayName)}
          onOpenSettings={onSettings}
        />

        <section className="fz-card fz-onboarding-card">
          <div className="fz-onboarding-meta">
            <span>{completed} dari 3 selesai</span>
            <span>± 2 menit</span>
          </div>
          <Progress value={(completed / 3) * 100} label={`Progres onboarding ${completed} dari 3`} />
          <p className="fz-onboarding-copy">
            Tiga langkah ini cukup untuk membuat Finz terasa berguna sejak hari pertama.
          </p>
          <div className="fz-checklist">
            {checklist.map((item, index) => (
              <div
                className="fz-check-item"
                data-active={index === activeIndex}
                data-done={item.done}
                key={item.title}
              >
                <span className="fz-check-mark">
                  {item.done ? <Icon name="check" size={16} /> : index + 1}
                </span>
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </span>
                {!item.done && <Icon name="chevron-right" size={18} />}
              </div>
            ))}
          </div>
          <button className="fz-primary-button fz-onboarding-add" type="button" onClick={onAddWallet}>
            Tambah dompet <Icon name="plus" size={18} />
          </button>
        </section>

        <section className="fz-soft-note">
          <span className="fz-note-icon"><Icon name="chat" size={18} /></span>
          <p><strong>Belum perlu mengisi apa pun.</strong> Finz akan menampilkan ringkasan setelah ada transaksi pertama.</p>
        </section>
      </div>
    );
  }

  const { income, expense } = periodSummary(data.transactions, false, data.today);
  const balance = data.wallets.reduce((total, wallet) => total + wallet.balance, 0);
  const savings = summarizeSavings(data.savingsGoals, data.today);
  const hasSavingsTargets = savings.activeCount > 0;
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
          {hasSavingsTargets && savings.totalCollected > 0 && (
            <span className="fz-card-support">Di tabungan {formatMoney(savings.totalCollected)}</span>
          )}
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
              {hasSavingsTargets && <span className="fz-percent-pill">{savings.progress}%</span>}
            </div>
            {hasSavingsTargets ? (
              <>
                <h2 className="fz-card-title">{savings.activeCount} target aktif</h2>
                <div className="fz-card-figure">
                  <p className="fz-card-amount">{formatMoney(savings.totalCollected)}</p>
                  <span className="fz-card-support">dari {formatMoney(savings.totalTarget)}</span>
                </div>
                <Progress value={savings.progress} label={`Tabungan ${savings.progress}%`} />
              </>
            ) : (
              <>
                <h2 className="fz-card-title">Belum ada target</h2>
                <p className="fz-card-support">Tentukan tujuan dan mulai sisihkan.</p>
              </>
            )}
            <div className="fz-card-bottom">
              <span className="fz-card-link">
                {hasSavingsTargets ? 'Buka rencana tabungan' : 'Buat target pertama'}
                <Icon name="chevron-right" size={16} />
              </span>
            </div>
          </a>
        </aside>
      </div>
    </div>
  );
}
