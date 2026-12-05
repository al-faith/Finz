import { useState } from 'react';
import type { FinanceSnapshot, Transaction } from '../data/repository';
import { isCashflowTransaction, periodSummary } from '../data/v2/money.ts';
import { amountFontClass, formatMoney, getInitials } from '../design/format';
import { PageHeader } from '../components/PageHeader';
import { TransactionRow } from '../components/TransactionRow';
import { TransactionDetailSheet } from '../components/TransactionDetailSheet';
import { Icon } from '../components/Icon';
import { Grid, Row, Stack } from '../components/layout';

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
  const { income, expense } = periodSummary(data.transactions, false, data.today);
  const incomeText = `+${formatMoney(income)}`;
  const expenseText = `-${formatMoney(expense)}`;
  const differenceText = formatMoney(income - expense);
  const filtered = filter === 'all'
    ? data.transactions
    : data.transactions.filter((item) => item.type === filter && isCashflowTransaction(item));

  return (
    <Stack className="fz-screen">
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

      <Grid className="fz-stat-grid" gap={4}>
        <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
          <Row className="fz-card-top">
            <span className="fz-card-label">Pemasukan</span>
          </Row>
          <strong className={`fz-card-amount fz-amount-income ${amountFontClass(incomeText)}`}>{incomeText}</strong>
        </Stack>
        <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
          <Row className="fz-card-top">
            <span className="fz-card-label">Pengeluaran</span>
          </Row>
          <strong className={`fz-card-amount fz-amount-expense ${amountFontClass(expenseText)}`}>{expenseText}</strong>
        </Stack>
        <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
          <Row className="fz-card-top">
            <span className="fz-card-label">Selisih</span>
          </Row>
          <strong className={`fz-card-amount ${amountFontClass(differenceText)}`}>{differenceText}</strong>
        </Stack>
      </Grid>

      <Row className="fz-filter-row" gap={2} role="group" aria-label="Filter transaksi">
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
      </Row>

      <Stack as="section" className="fz-card fz-tx-list-card" gap={2}>
        {filtered.length === 0 ? (
          <p className="fz-empty-copy">Belum ada transaksi di filter ini.</p>
        ) : (
          <Stack className="fz-tx-list">
            {filtered.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                category={data.categories.find((item) => item.id === transaction.categoryId)}
                wallet={data.wallets.find((item) => item.id === transaction.walletId)}
                onSelect={() => setSelected(transaction)}
              />
            ))}
          </Stack>
        )}
      </Stack>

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
    </Stack>
  );
}
