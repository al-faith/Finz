import { useEffect, useMemo, useRef, useState } from 'react';
import type { FinanceSnapshot, MonthTransactions, Transaction } from '../data/repository';
import {
  buildMonthReport,
  compareMonths,
  thriftStatus,
  type HistoryItem,
  type ThriftStatus,
} from '../domain/history';
import { lastMonths, localDateString, monthLabel, shiftMonth } from '../design/dates';
import { amountFontClass, formatMoney, getInitials } from '../design/format';
import { PageHeader } from '../components/PageHeader';
import { TransactionRow } from '../components/TransactionRow';
import { TransactionDetailSheet } from '../components/TransactionDetailSheet';
import { Sheet } from '../components/Sheet';
import { CategoryBars, DailyExpenseChart, MonthlyBars, type MonthChartPoint } from '../components/HistoryCharts';
import { Icon, type IconName } from '../components/Icon';
import { Grid, Row, Stack } from '../components/layout';
import '../design/history.css';

type Filter = 'all' | 'income' | 'expense' | 'transfer';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'income', label: 'Pemasukan' },
  { id: 'expense', label: 'Pengeluaran' },
  { id: 'transfer', label: 'Transfer' },
];

const PAGE_SIZE = 50;

const STATUS_META: Record<ThriftStatus, { label: string; icon: IconName; copy: string }> = {
  hemat: {
    label: 'Hemat',
    icon: 'check',
    copy: 'Kamu menyisihkan minimal 20% pemasukan bulan ini.',
  },
  seimbang: {
    label: 'Seimbang',
    icon: 'chart',
    copy: 'Pemasukan masih menutup pengeluaran, tapi belum sampai 20% tersisa.',
  },
  boros: {
    label: 'Boros',
    icon: 'arrow-up',
    copy: 'Pengeluaran bulan ini lebih besar dari pemasukan.',
  },
  'belum-cukup-data': {
    label: 'Belum cukup data',
    icon: 'help',
    copy: 'Belum ada pemasukan yang bisa dihitung bulan ini.',
  },
};

function comparisonCopy(change: number | null, loading: boolean): string {
  if (loading) return 'Memuat pembanding bulan lalu...';
  if (change == null) return 'Belum ada pembanding bulan lalu.';
  if (change === 0) return 'Pengeluaran sama dengan bulan lalu.';
  return `Pengeluaran ${change > 0 ? 'naik' : 'turun'} ${Math.abs(change)}% dari bulan lalu.`;
}

function comparisonIcon(change: number | null): IconName {
  if (change == null) return 'info';
  if (change > 0) return 'arrow-up';
  if (change < 0) return 'arrow-down';
  return 'check';
}

function dayLabel(date: string, today: string): string {
  if (date === today) return 'Hari ini';
  const yesterday = new Date(`${today}T00:00:00`);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date === localDateString(yesterday)) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

function matchesFilter(item: Transaction, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'income') return item.type === 'income' && !item.isOpeningBalance;
  return item.type === filter;
}

export function TransactionsScreen({
  data,
  currentTruncated,
  loadMonth,
  onCatat,
  onSettings,
  onDeleteTransaction,
}: {
  data: FinanceSnapshot;
  currentTruncated: boolean;
  loadMonth?: (month: string) => Promise<MonthTransactions>;
  onCatat: () => void;
  onSettings: () => void;
  onDeleteTransaction?: (id: string) => void;
}) {
  const currentMonth = data.today.slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [entries, setEntries] = useState<Record<string, MonthTransactions>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [monthSheetOpen, setMonthSheetOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const inFlight = useRef(new Set<string>());

  const currentEntry = useMemo<MonthTransactions>(
    () => ({ items: data.transactions, truncated: currentTruncated }),
    [data.transactions, currentTruncated],
  );
  const categoryNames = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category.name])),
    [data.categories],
  );
  const categories = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category])),
    [data.categories],
  );
  const wallets = useMemo(
    () => new Map(data.wallets.map((wallet) => [wallet.id, wallet])),
    [data.wallets],
  );

  useEffect(() => {
    setSelectedMonth(currentMonth);
  }, [currentMonth]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setFilter('all');
  }, [selectedMonth]);

  useEffect(() => {
    const needed = new Set([
      ...lastMonths(currentMonth, 6),
      selectedMonth,
      shiftMonth(selectedMonth, -1),
    ]);

    for (const month of needed) {
      if (month === currentMonth || entries[month] || failed[month] || inFlight.current.has(month)) continue;
      if (!loadMonth) {
        setFailed((previous) => ({ ...previous, [month]: true }));
        continue;
      }
      inFlight.current.add(month);
      setLoading((previous) => ({ ...previous, [month]: true }));
      loadMonth(month)
        .then((entry) => {
          setEntries((previous) => ({ ...previous, [month]: entry }));
        })
        .catch(() => {
          setFailed((previous) => ({ ...previous, [month]: true }));
        })
        .finally(() => {
          inFlight.current.delete(month);
          setLoading((previous) => {
            const next = { ...previous };
            delete next[month];
            return next;
          });
        });
    }
  }, [currentMonth, selectedMonth, entries, failed, loadMonth]);

  const entryFor = (month: string): MonthTransactions | undefined =>
    month === currentMonth ? currentEntry : entries[month];

  const toHistory = (items: readonly Transaction[]): HistoryItem[] => items.map((item) => ({
    ...item,
    categoryName: categoryNames.get(item.categoryId),
    description: item.title,
  }));

  const selectedEntry = entryFor(selectedMonth);
  const selectedReport = selectedEntry
    ? buildMonthReport(toHistory(selectedEntry.items), selectedEntry.truncated, selectedMonth, data.today)
    : null;
  const previousMonth = shiftMonth(selectedMonth, -1);
  const previousEntry = entryFor(previousMonth);
  const previousReport = previousEntry
    ? buildMonthReport(toHistory(previousEntry.items), previousEntry.truncated, previousMonth, data.today)
    : null;
  const comparison = selectedReport && previousReport ? compareMonths(selectedReport, previousReport) : null;
  const previousLoading = previousEntry == null && Boolean(loading[previousMonth]);
  const status = selectedReport ? thriftStatus(selectedReport) : 'belum-cukup-data';
  const statusMeta = STATUS_META[status];

  const chartData: MonthChartPoint[] = lastMonths(currentMonth, 6).map((month) => {
    const entry = entryFor(month);
    const report = entry
      ? buildMonthReport(toHistory(entry.items), entry.truncated, month, data.today)
      : null;
    return {
      month,
      label: monthLabel(month).slice(0, 3),
      income: report?.income ?? 0,
      expense: report?.expense ?? 0,
    };
  });

  const filteredTransactions = selectedEntry
    ? selectedEntry.items
      .filter((item) => matchesFilter(item, filter))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    : [];
  const visibleTransactions = filteredTransactions.slice(0, visibleCount);
  const groups: Array<{ date: string; label: string; total: number; items: Transaction[] }> = [];
  for (const transaction of visibleTransactions) {
    const last = groups.at(-1);
    const group = last?.date === transaction.date
      ? last
      : (() => {
        const created = { date: transaction.date, label: dayLabel(transaction.date, data.today), total: 0, items: [] as Transaction[] };
        groups.push(created);
        return created;
      })();
    group.items.push(transaction);
    if (!transaction.isOpeningBalance) {
      group.total += transaction.type === 'income' ? transaction.amount : transaction.type === 'expense' ? -transaction.amount : 0;
    }
  }

  const monthOptions = lastMonths(currentMonth, 12).reverse();
  const canGoNext = selectedMonth < currentMonth;
  const selectedFailed = Boolean(failed[selectedMonth]) && selectedEntry == null;
  const selectedLoading = selectedEntry == null && !selectedFailed;
  const isEmpty = selectedEntry != null && selectedEntry.items.length === 0;
  const incomeText = `+${formatMoney(selectedReport?.income ?? 0)}`;
  const expenseText = `-${formatMoney(selectedReport?.expense ?? 0)}`;
  const differenceText = formatMoney(selectedReport?.net ?? 0);
  const savingsRateText = selectedReport?.savingsRate == null
    ? '-'
    : `${Math.round(selectedReport.savingsRate * 100)}%`;

  const retry = (month: string) => {
    setFailed((previous) => {
      const next = { ...previous };
      delete next[month];
      return next;
    });
  };

  return (
    <Stack className="fz-screen fz-history-screen">
      <PageHeader
        eyebrow="Riwayat"
        title="Transaksi"
        description="Riwayat per bulan"
        initials={getInitials(data.profile.displayName)}
        onOpenSettings={onSettings}
        action={(
          <button className="fz-primary-button fz-header-catat" type="button" onClick={onCatat}>
            <Icon name="plus" size={17} /> Catat
          </button>
        )}
      />

      <Row className="fz-month-picker" justify="space-between" gap={2}>
        <button
          className="fz-icon-button"
          type="button"
          aria-label="Bulan sebelumnya"
          onClick={() => setSelectedMonth((month) => shiftMonth(month, -1))}
        >
          <Icon name="back" size={20} />
        </button>
        <button
          className="fz-month-picker-label"
          type="button"
          aria-haspopup="dialog"
          aria-expanded={monthSheetOpen}
          onClick={() => setMonthSheetOpen(true)}
        >
          {monthLabel(selectedMonth)}
          <Icon name="calendar" size={17} />
        </button>
        <button
          className="fz-icon-button"
          type="button"
          aria-label="Bulan berikutnya"
          disabled={!canGoNext}
          onClick={() => {
            if (canGoNext) setSelectedMonth((month) => shiftMonth(month, 1));
          }}
        >
          <Icon name="chevron-right" size={20} />
        </button>
      </Row>

      {selectedLoading && (
        <Stack className="fz-card fz-history-state" gap={2} role="status">
          <strong>Memuat riwayat bulan ini...</strong>
          <p>Sebentar, data bulan yang kamu pilih sedang disiapkan.</p>
        </Stack>
      )}

      {selectedFailed && (
        <Stack className="fz-card fz-history-state" gap={3}>
          <strong>Riwayat bulan ini belum bisa dimuat.</strong>
          <p>Coba lagi sebentar lagi, data lain tetap aman.</p>
          <button className="fz-secondary-button" type="button" onClick={() => retry(selectedMonth)}>
            Coba lagi
          </button>
        </Stack>
      )}

      {isEmpty && (
        <Stack className="fz-card fz-history-empty" gap={3}>
          <span className="fz-icon-tile fz-icon-tile-kunyit"><Icon name="receipt" size={20} /></span>
          <strong>Belum ada transaksi bulan ini.</strong>
          <p>Mulai dari satu catatan kecil, nanti ringkasannya muncul di sini.</p>
          <button className="fz-primary-button" type="button" onClick={onCatat}>
            <Icon name="plus" size={17} /> Catat transaksi
          </button>
        </Stack>
      )}

      {selectedReport && selectedEntry && !isEmpty && (
        <div className="fz-history-layout">
          <Grid className="fz-history-stats" gap={3}>
            <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
              <Row className="fz-card-top"><span className="fz-card-label">Pemasukan</span></Row>
              <strong className={`fz-card-amount fz-amount-income ${amountFontClass(incomeText)}`}>{incomeText}</strong>
            </Stack>
            <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
              <Row className="fz-card-top"><span className="fz-card-label">Pengeluaran</span></Row>
              <strong className={`fz-card-amount fz-amount-expense ${amountFontClass(expenseText)}`}>{expenseText}</strong>
            </Stack>
            <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
              <Row className="fz-card-top"><span className="fz-card-label">Selisih</span></Row>
              <strong className={`fz-card-amount ${amountFontClass(differenceText)}`}>{differenceText}</strong>
            </Stack>
            <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
              <Row className="fz-card-top"><span className="fz-card-label">Tingkat tabungan</span></Row>
              <strong className={`fz-card-amount ${amountFontClass(savingsRateText)}`}>{savingsRateText}</strong>
            </Stack>
          </Grid>

          <Stack as="section" className="fz-card fz-history-status-line" gap={2}>
            <Row className="fz-history-status-line-row" align="flex-start" gap={3}>
              <span className="fz-status-chip" data-status={status}>
                <Icon name={statusMeta.icon} size={16} />
                {statusMeta.label}
              </span>
              <Row className="fz-history-compare" align="flex-start" gap={2}>
                <span className="fz-history-compare-icon"><Icon name={comparisonIcon(comparison?.expense ?? null)} size={16} /></span>
                <p>{comparisonCopy(comparison?.expense ?? null, previousLoading)}</p>
              </Row>
            </Row>
          </Stack>

          {!selectedReport.complete && (
            <p className="fz-history-warning" role="status">
              Bulan ini punya lebih dari 1000 transaksi. Angka belum lengkap.
            </p>
          )}

          <Stack as="section" className="fz-card fz-history-chart-card fz-history-chart" gap={4}>
            <Stack gap={1}>
              <h2 className="fz-card-title">Enam bulan terakhir</h2>
              <p className="fz-card-meta">Ketuk batang untuk pindah bulan.</p>
            </Stack>
            <MonthlyBars data={chartData} selected={selectedMonth} onSelect={setSelectedMonth} />
          </Stack>

          <Stack as="section" className="fz-card fz-history-thrift" gap={4}>
            <h2 className="fz-card-title">Keborosan</h2>
            <span className="fz-status-chip" data-status={status}>
              <Icon name={statusMeta.icon} size={16} />
              {statusMeta.label}
            </span>
            <p className="fz-history-thrift-copy">{statusMeta.copy}</p>
            <p className="fz-card-meta">Hemat bila minimal 20% pemasukan tersisa.</p>
            {selectedReport.biggestExpense ? (
              <Stack className="fz-history-biggest" gap={1}>
                <span className="fz-card-label">Pengeluaran terbesar</span>
                <strong>{selectedReport.biggestExpense.description ?? selectedReport.biggestExpense.categoryName ?? 'Pengeluaran'}</strong>
                <span className="fz-amount-expense">{formatMoney(selectedReport.biggestExpense.amount)}</span>
              </Stack>
            ) : (
              <p className="fz-empty-copy">Belum ada pengeluaran bulan ini.</p>
            )}
            <Row className="fz-history-compare" align="flex-start" gap={2}>
              <span className="fz-history-compare-icon"><Icon name={comparisonIcon(comparison?.expense ?? null)} size={16} /></span>
              <p>{comparisonCopy(comparison?.expense ?? null, previousLoading)}</p>
            </Row>
          </Stack>

          <Stack className="fz-history-side" gap={4}>
            <Stack as="section" className="fz-card fz-history-category" gap={4}>
              <h2 className="fz-card-title">Pengeluaran per kategori</h2>
              <CategoryBars slices={selectedReport.byCategory} />
            </Stack>

            <Stack as="section" className="fz-card fz-history-daily" gap={4}>
              <h2 className="fz-card-title">Pengeluaran harian</h2>
              <DailyExpenseChart
                daily={selectedReport.dailyExpense}
                average={selectedReport.averageDaily}
                label={monthLabel(selectedMonth)}
              />
            </Stack>
          </Stack>

          <Stack as="section" className="fz-card fz-history-list" gap={4}>
            <h2 className="fz-card-title">Daftar transaksi</h2>
            <Stack className="fz-history-list-body" gap={3}>
              <Row className="fz-filter-row" gap={2} role="group" aria-label="Filter transaksi">
                {FILTERS.map((item) => (
                  <button
                    key={item.id}
                    className="fz-filter-chip"
                    type="button"
                    aria-pressed={filter === item.id}
                    onClick={() => {
                      setFilter(item.id);
                      setVisibleCount(PAGE_SIZE);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </Row>

              {filteredTransactions.length === 0 ? (
                <p className="fz-empty-copy">Belum ada transaksi di filter ini.</p>
              ) : (
                <Stack className="fz-history-days" gap={4}>
                  {groups.map((group) => (
                    <Stack className="fz-history-day" gap={1} key={group.date}>
                      <Row className="fz-history-day-head" justify="space-between" gap={3}>
                        <strong>{group.label}</strong>
                        <span className={group.total < 0 ? 'fz-amount-expense' : group.total > 0 ? 'fz-amount-income' : undefined}>
                          {formatMoney(group.total)}
                        </span>
                      </Row>
                      <Stack className="fz-tx-list">
                        {group.items.map((transaction) => (
                          <TransactionRow
                            key={transaction.id}
                            transaction={transaction}
                            category={categories.get(transaction.categoryId)}
                            wallet={wallets.get(transaction.walletId)}
                            onSelect={() => setSelectedTransaction(transaction)}
                          />
                        ))}
                      </Stack>
                    </Stack>
                  ))}
                </Stack>
              )}

              {filteredTransactions.length > visibleCount && (
                <button
                  className="fz-secondary-button"
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                >
                  Tampilkan lagi
                </button>
              )}
            </Stack>
          </Stack>
        </div>
      )}

      {monthSheetOpen && (
        <Sheet onClose={() => setMonthSheetOpen(false)} labelledBy="fz-month-title" panelClassName="fz-month-sheet">
          {(close) => (
            <>
              <div className="fz-sheet-handle" aria-hidden="true" />
              <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
                <Stack gap={1}>
                  <p className="fz-eyebrow">Riwayat</p>
                  <h2 className="fz-display" id="fz-month-title">Pilih bulan</h2>
                </Stack>
                <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
                  <Icon name="close" size={20} />
                </button>
              </Row>
              <Grid className="fz-month-options" gap={2}>
                {monthOptions.map((month) => (
                  <button
                    key={month}
                    className="fz-month-option"
                    type="button"
                    aria-pressed={month === selectedMonth}
                    onClick={() => {
                      setSelectedMonth(month);
                      close();
                    }}
                  >
                    {monthLabel(month)}
                  </button>
                ))}
              </Grid>
            </>
          )}
        </Sheet>
      )}

      {selectedTransaction && (
        <TransactionDetailSheet
          transaction={selectedTransaction}
          category={categories.get(selectedTransaction.categoryId)}
          wallet={wallets.get(selectedTransaction.walletId)}
          canDelete={Boolean(onDeleteTransaction) && !selectedTransaction.isOpeningBalance}
          onClose={() => setSelectedTransaction(null)}
          onDelete={() => {
            onDeleteTransaction?.(selectedTransaction.id);
            setSelectedTransaction(null);
          }}
        />
      )}
    </Stack>
  );
}
