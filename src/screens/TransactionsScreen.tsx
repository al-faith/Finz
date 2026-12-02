import { useState } from 'react';
import type { FinanceSnapshot, Transaction } from '../data/repository';
import { formatMoney, getInitials } from '../design/format';
import { PageHeader } from '../components/PageHeader';
import { TransactionRow } from '../components/TransactionRow';
import { TransactionDetailSheet } from '../components/TransactionDetailSheet';
import { Icon } from '../components/Icon';

type Filter = 'all' | 'income' | 'expense';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'income', label: 'Pemasukan' },
  { id: 'expense', label: 'Pengeluaran' },
];

export function TransactionsScreen({
  data,
  onCatat,
  onSettings,
  onDeleteTransaction,
}: {
  data: FinanceSnapshot;
  onCatat: () => void;
  onSettings: () => void;
  onDeleteTransaction?: (id: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Transaction | null>(null);
  const month = data.today.slice(0, 7);
  const monthTransactions = data.transactions.filter((item) => item.date.startsWith(month));
  const income = monthTransactions
    .filter((item) => item.type === 'income' && !item.isOpeningBalance)
    .reduce((total, item) => total + item.amount, 0);
  const expense = monthTransactions
    .filter((item) => item.type === 'expense' && !item.isOpeningBalance)
    .reduce((total, item) => total + item.amount, 0);
  const filtered = filter === 'all'
    ? data.transactions
    : data.transactions.filter((item) => item.type === filter && !(filter === 'income' && item.isOpeningBalance));

  return (
    <div className="fz-screen">
      <PageHeader
        eyebrow="Riwayat"
        title="Transaksi"
        description="Semua catatan pemasukan dan pengeluaranmu."
        initials={getInitials(data.profile.displayName)}
        onOpenSettings={onSettings}
        action={(
          <button className="fz-primary-button fz-header-catat" type="button" onClick={onCatat}>
            <Icon name="plus" size={17} /> Catat
          </button>
        )}
      />

      <div className="fz-stat-grid">
        <section className="fz-stat-card fz-number-card">
          <div className="fz-card-top">
            <span className="fz-card-label">Pemasukan</span>
          </div>
          <strong className="fz-card-amount fz-amount-income">+{formatMoney(income)}</strong>
        </section>
        <section className="fz-stat-card fz-number-card">
          <div className="fz-card-top">
            <span className="fz-card-label">Pengeluaran</span>
          </div>
          <strong className="fz-card-amount fz-amount-expense">-{formatMoney(expense)}</strong>
        </section>
      </div>

      <div className="fz-filter-row" role="group" aria-label="Filter transaksi">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            className="fz-filter-chip"
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="fz-card fz-tx-list-card">
        {filtered.length === 0 ? (
          <p className="fz-empty-copy">Belum ada transaksi di filter ini.</p>
        ) : (
          <div className="fz-tx-list">
            {filtered.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                category={data.categories.find((item) => item.id === transaction.categoryId)}
                wallet={data.wallets.find((item) => item.id === transaction.walletId)}
                onSelect={() => setSelected(transaction)}
              />
            ))}
          </div>
        )}
      </section>

      {selected && (
        <TransactionDetailSheet
          transaction={selected}
          category={data.categories.find((item) => item.id === selected.categoryId)}
          wallet={data.wallets.find((item) => item.id === selected.walletId)}
          canDelete={Boolean(onDeleteTransaction) && !selected.isOpeningBalance}
          onClose={() => setSelected(null)}
          onDelete={() => {
            onDeleteTransaction?.(selected.id);
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}
