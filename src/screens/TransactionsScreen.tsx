import { useEffect, useMemo, useState } from 'react';
import type { FinanceSnapshot, MonthTransactions, Transaction } from '../data/repository';
import {
  buildMonthReport,
  bucketize,
  buildPeriodReport,
  compareMonths,
  monthsInRange,
  resolvePeriod,
  thriftStatus,
  type HistoryItem,
  type PeriodMode,
  type ThriftStatus,
} from '../domain/history';
import { ID_MONTHS, shiftDate, shiftMonth } from '../design/dates';
import { amountFontClass, formatMoney } from '../design/format';
import { PageHeader } from '../components/PageHeader';
import { TransactionRow } from '../components/TransactionRow';
import { TransactionDetailSheet } from '../components/TransactionDetailSheet';
import { Sheet } from '../components/Sheet';
import { CategoryBars, DailyExpenseChart, PeriodBars } from '../components/HistoryCharts';
import { DatePicker } from '../components/DatePicker';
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
const MAX_CUSTOM_DAYS = 366;

const STATUS_META: Record<ThriftStatus, { label: string; icon: IconName; copy: string }> = {
  hemat: {
    label: 'Hemat',
    icon: 'check',
    copy: 'Kamu menyisihkan minimal 20% pemasukan di periode ini.',
  },
  seimbang: {
    label: 'Seimbang',
    icon: 'chart',
    copy: 'Pemasukan masih menutup pengeluaran, tapi belum sampai 20% tersisa.',
  },
  boros: {
    label: 'Boros',
    icon: 'arrow-up',
    copy: 'Pengeluaran periode ini lebih besar dari pemasukan.',
  },
  'belum-cukup-data': {
    label: 'Belum cukup data',
    icon: 'help',
    copy: 'Belum ada pemasukan yang bisa dihitung di periode ini.',
  },
};

function formatPercentDelta(change: number): string {
  return Math.abs(change).toLocaleString('id-ID', { maximumFractionDigits: 1 });
}

function comparisonCopy(change: number | null, loading: boolean): string {
  if (loading) return 'Memuat pembanding bulan lalu...';
  if (change == null) return 'Belum ada data bulan lalu untuk dibandingkan.';
  if (change === 0) return 'Pengeluaran sama dengan bulan lalu.';
  return `Pengeluaran ${change > 0 ? 'naik' : 'turun'} ${formatPercentDelta(change)}% dari bulan lalu.`;
}

function comparisonBadge(change: number | null): { tone: 'good' | 'warn' | 'neutral'; icon: IconName; label: string } | null {
  if (change == null) return null;
  if (change === 0) return { tone: 'neutral', icon: 'check', label: 'Sama dgn bln lalu' };
  const pct = formatPercentDelta(change);
  if (change < 0) return { tone: 'good', icon: 'arrow-down', label: `${pct}% vs bln lalu` };
  return { tone: 'warn', icon: 'arrow-up', label: `+${pct}% vs bln lalu` };
}

function dayLabel(date: string, today: string): string {
  if (date === today) return 'Hari ini';
  const yesterday = shiftDate(today, -1);
  if (date === yesterday) return 'Kemarin';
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

function monthValue(year: number, index: number): string {
  return `${year}-${String(index + 1).padStart(2, '0')}`;
}

export function TransactionsScreen({
  data,
  loadMonth,
  loadRange,
  onCatat,
  onSettings,
  onDeleteTransaction,
}: {
  data: FinanceSnapshot;
  loadMonth?: (month: string) => Promise<MonthTransactions>;
  loadRange?: (from: string, to: string) => Promise<MonthTransactions>;
  onCatat: () => void;
  onSettings: () => void;
  onDeleteTransaction?: (id: string) => void;
}) {
  const today = data.today;
  const currentMonth = today.slice(0, 7);
  const currentYear = Number(today.slice(0, 4));
  const [mode, setMode] = useState<PeriodMode>('bulan');
  const [monthAnchor, setMonthAnchor] = useState(currentMonth);
  const [yearAnchor, setYearAnchor] = useState(currentYear);
  const [customFrom, setCustomFrom] = useState(shiftDate(today, -29));
  const [customTo, setCustomTo] = useState(today);
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const [periodTab, setPeriodTab] = useState<'bulan' | 'rentang'>('bulan');
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [sheetYear, setSheetYear] = useState(currentYear);
  const [filter, setFilter] = useState<Filter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [activeBucketKey, setActiveBucketKey] = useState<string | null>(null);
  const [statusInfoOpen, setStatusInfoOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [range, setRange] = useState<{ from: string; to: string; entry: MonthTransactions } | null>(() => {
    const initial = resolvePeriod('bulan', {
      month: currentMonth,
      year: currentYear,
      from: shiftDate(today, -29),
      to: today,
    }, today);
    return {
      from: initial.from,
      to: initial.to,
      entry: {
        items: data.transactions.filter((item) => item.date >= initial.from && item.date <= initial.to),
        truncated: false,
      },
    };
  });
  const [rangeStatus, setRangeStatus] = useState<'loading' | 'ready' | 'error'>('ready');
  const [previous, setPrevious] = useState<{ month: string; entry: MonthTransactions } | null>(null);
  const [previousFailed, setPreviousFailed] = useState(false);

  const period = useMemo(
    () => resolvePeriod(mode, {
      month: monthAnchor,
      year: yearAnchor,
      from: customFrom,
      to: customTo,
    }, today),
    [mode, monthAnchor, yearAnchor, customFrom, customTo, today],
  );

  useEffect(() => {
    setMonthAnchor(currentMonth);
    setYearAnchor(currentYear);
    setCustomFrom(shiftDate(today, -29));
    setCustomTo(today);
  }, [currentMonth, currentYear, today]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setFilter('all');
    setActiveBucketKey(null);
    setStatusInfoOpen(false);
  }, [period.from, period.to]);

  const periodOverlapsCurrentMonth =
    period.from.slice(0, 7) <= currentMonth && period.to.slice(0, 7) >= currentMonth;

  useEffect(() => {
    let active = true;
    const isSamePeriod = range != null && range.from === period.from && range.to === period.to;
    if (!isSamePeriod) {
      setRangeStatus('loading');
    }
    const load = loadRange
      ? loadRange(period.from, period.to)
      : loadMonth
        ? Promise.all(monthsInRange(period.from, period.to).map((month) => loadMonth(month)))
          .then((entries) => ({
            items: entries
              .flatMap((entry) => entry.items)
              .filter((item) => item.date >= period.from && item.date <= period.to),
            truncated: entries.some((entry) => entry.truncated),
          }))
        : Promise.resolve({ items: [], truncated: false });

    load
      .then((entry) => {
        if (!active) return;
        setRange({ from: period.from, to: period.to, entry });
        setRangeStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        setRange(null);
        setRangeStatus('error');
      });

    return () => {
      active = false;
    };
  }, [
    loadMonth,
    loadRange,
    period.from,
    period.to,
    reloadKey,
    periodOverlapsCurrentMonth ? data.transactions : null,
  ]);

  const previousMonth = period.mode === 'bulan' ? shiftMonth(period.from.slice(0, 7), -1) : null;

  useEffect(() => {
    setPrevious(null);
    setPreviousFailed(false);
    if (!previousMonth || !loadMonth) return;
    let active = true;
    loadMonth(previousMonth)
      .then((entry) => {
        if (active) setPrevious({ month: previousMonth, entry });
      })
      .catch(() => {
        if (active) setPreviousFailed(true);
      });
    return () => {
      active = false;
    };
  }, [previousMonth, loadMonth]);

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

  const rangeReady = range != null && range.from === period.from && range.to === period.to;
  const rangeEntry = rangeReady ? range.entry : null;
  const historyItems = useMemo<HistoryItem[]>(
    () => (rangeEntry?.items ?? []).map((item) => ({
      ...item,
      categoryName: categoryNames.get(item.categoryId),
      description: item.title,
    })),
    [rangeEntry, categoryNames],
  );
  const report = rangeEntry
    ? buildPeriodReport(historyItems, period.from, period.to, rangeEntry.truncated)
    : null;
  const previousReport = previous && previous.month === previousMonth
    ? buildMonthReport(
      historyItemsFor(previous.entry.items, categoryNames),
      previous.entry.truncated,
      previous.month,
      today,
    )
    : null;
  const comparison = period.mode === 'bulan' && report && previousReport
    ? compareMonths(report, previousReport)
    : null;
  const previousLoading = Boolean(previousMonth) && previous == null && !previousFailed;
  const trendBadge = period.mode === 'bulan' ? comparisonBadge(comparison?.expense ?? null) : null;
  const status = report ? thriftStatus(report) : 'belum-cukup-data';
  const statusMeta = STATUS_META[status];
  const buckets = report ? bucketize(historyItems, period.from, period.to, period.granularity) : [];
  const activeBucket = buckets.find((bucket) => bucket.key === activeBucketKey) ?? null;

  const filteredTransactions = rangeEntry
    ? rangeEntry.items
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
        const created = { date: transaction.date, label: dayLabel(transaction.date, today), total: 0, items: [] as Transaction[] };
        groups.push(created);
        return created;
      })();
    group.items.push(transaction);
    if (!transaction.isOpeningBalance) {
      group.total += transaction.type === 'income' ? transaction.amount : transaction.type === 'expense' ? -transaction.amount : 0;
    }
  }

  const selectedFailed = rangeStatus === 'error';
  const selectedLoading = !selectedFailed && !rangeReady;
  const isEmpty = rangeReady && rangeEntry != null && rangeEntry.items.length === 0;
  const incomeText = `+${formatMoney(report?.income ?? 0)}`;
  const expenseText = `-${formatMoney(report?.expense ?? 0)}`;
  const differenceText = formatMoney(report?.net ?? 0);
  const savingsRateText = report?.savingsRate == null
    ? '-'
    : `${Math.round(report.savingsRate * 100)}%`;
  const canGoNextMonth = monthAnchor < currentMonth;
  const canGoNextYear = yearAnchor < currentYear;
  const canGoNextSheetYear = sheetYear < currentYear;
  const unitLabel = period.granularity === 'hari' ? 'hari' : period.granularity === 'minggu' ? 'minggu' : 'bulan';

  function openPeriodSheet() {
    setSheetYear(Number(monthAnchor.slice(0, 4)));
    setPeriodTab(mode === 'bulan' ? 'bulan' : 'rentang');
    setCustomRangeOpen(false);
    setPeriodSheetOpen(true);
  }

  function chooseCustomFrom(value: string) {
    let nextTo = customTo;
    let nextFrom = value;
    if (nextFrom > nextTo) nextTo = nextFrom;
    const earliest = shiftDate(nextTo, -(MAX_CUSTOM_DAYS - 1));
    if (nextFrom < earliest) nextFrom = earliest;
    setCustomFrom(nextFrom);
    setCustomTo(nextTo);
  }

  function chooseCustomTo(value: string) {
    let nextFrom = customFrom;
    let nextTo = value;
    if (nextTo < nextFrom) nextFrom = nextTo;
    const latest = shiftDate(nextFrom, MAX_CUSTOM_DAYS - 1);
    if (nextTo > latest) nextTo = latest;
    setCustomFrom(nextFrom);
    setCustomTo(nextTo);
  }

  function selectBucket(bucket: { from: string; key: string }) {
    if (period.mode === 'bulan') {
      setMonthAnchor(bucket.from.slice(0, 7));
    } else {
      setActiveBucketKey(bucket.key);
    }
  }

  return (
    <Stack className="fz-screen fz-history-screen">
      <PageHeader
        eyebrow="Riwayat"
        title="Transaksi"
        description="Riwayat dan analisis periode"
        onOpenSettings={onSettings}
      />

      <Row className="fz-period-control" gap={2}>
        {mode === 'bulan' && (
          <button
            className="fz-icon-button"
            type="button"
            aria-label="Bulan sebelumnya"
            onClick={() => setMonthAnchor((month) => shiftMonth(month, -1))}
          >
            <Icon name="back" size={20} />
          </button>
        )}
        {mode === 'tahun' && (
          <button
            className="fz-icon-button"
            type="button"
            aria-label="Tahun sebelumnya"
            onClick={() => setYearAnchor((year) => year - 1)}
          >
            <Icon name="back" size={20} />
          </button>
        )}

        <button
          className="fz-period-main"
          type="button"
          aria-haspopup="dialog"
          aria-expanded={periodSheetOpen}
          onClick={openPeriodSheet}
        >
          <Icon name="calendar" size={18} />
          <span aria-live="polite">{period.label}</span>
          <span className="fz-chevron-down"><Icon name="chevron-right" size={16} /></span>
        </button>

        {mode === 'bulan' && (
          <button
            className="fz-icon-button"
            type="button"
            aria-label="Bulan berikutnya"
            disabled={!canGoNextMonth}
            onClick={() => {
              if (canGoNextMonth) setMonthAnchor((month) => shiftMonth(month, 1));
            }}
          >
            <Icon name="chevron-right" size={20} />
          </button>
        )}
        {mode === 'tahun' && (
          <button
            className="fz-icon-button"
            type="button"
            aria-label="Tahun berikutnya"
            disabled={!canGoNextYear}
            onClick={() => {
              if (canGoNextYear) setYearAnchor((year) => year + 1);
            }}
          >
            <Icon name="chevron-right" size={20} />
          </button>
        )}
      </Row>

      {selectedLoading && (
        <Stack className="fz-card fz-history-state" gap={2} role="status">
          <strong>Memuat riwayat periode ini...</strong>
          <p>Sebentar, data periode yang kamu pilih sedang disiapkan.</p>
        </Stack>
      )}

      {selectedFailed && (
        <Stack className="fz-card fz-history-state" gap={3}>
          <strong>Riwayat periode ini belum bisa dimuat.</strong>
          <p>Coba lagi sebentar lagi, data lain tetap aman.</p>
          <button className="fz-secondary-button" type="button" onClick={() => setReloadKey((key) => key + 1)}>
            Coba lagi
          </button>
        </Stack>
      )}

      {isEmpty && (
        <Stack className="fz-card fz-history-empty" gap={3}>
          <span className="fz-icon-tile fz-icon-tile-kunyit"><Icon name="receipt" size={20} /></span>
          <strong>Belum ada transaksi di periode ini.</strong>
          <p>Mulai dari satu catatan kecil, nanti ringkasannya muncul di sini.</p>
          <button className="fz-primary-button" type="button" onClick={onCatat}>
            <Icon name="plus" size={17} /> Catat transaksi
          </button>
        </Stack>
      )}

      {report && rangeEntry && !isEmpty && (
        <div className="fz-history-layout">
          <Grid className="fz-history-stats" gap={3}>
            <Stack as="section" className="fz-stat-card fz-stat-card-income fz-number-card" gap={2}>
              <Row className="fz-card-top">
                <span className="fz-stat-label"><i className="fz-stat-dot fz-stat-dot-income" /> Pemasukan</span>
              </Row>
              <strong className={`fz-card-amount fz-amount-income ${amountFontClass(incomeText)}`}>{incomeText}</strong>
            </Stack>
            <Stack as="section" className="fz-stat-card fz-stat-card-expense fz-number-card" gap={2}>
              <Row className="fz-card-top">
                <span className="fz-stat-label"><i className="fz-stat-dot fz-stat-dot-expense" /> Pengeluaran</span>
              </Row>
              <strong className={`fz-card-amount fz-amount-expense ${amountFontClass(expenseText)}`}>{expenseText}</strong>
            </Stack>
            <Stack as="section" className="fz-stat-card fz-number-card" gap={2}>
              <Row className="fz-card-top"><span className="fz-stat-label">Selisih</span></Row>
              <strong className={`fz-card-amount ${amountFontClass(differenceText)}`}>{differenceText}</strong>
            </Stack>
            <Stack as="section" className="fz-stat-card fz-stat-card-savings fz-number-card" gap={2}>
              <Row className="fz-card-top">
                <span className="fz-stat-label"><i className="fz-stat-dot fz-stat-dot-savings" /> Tingkat tabungan</span>
              </Row>
              <strong className={`fz-card-amount ${amountFontClass(savingsRateText)}`}>{savingsRateText}</strong>
            </Stack>
          </Grid>

          <Stack as="section" className="fz-card fz-history-status-line" gap={2}>
            <Row className="fz-history-status-line-row" align="center" justify="space-between" gap={2}>
              <Row className="fz-history-status-pills" align="center" gap={2}>
                <span className="fz-status-chip" data-status={status}>
                  <Icon name={statusMeta.icon} size={15} />
                  {statusMeta.label}
                </span>
                {trendBadge && (
                  <span className="fz-trend-pill" data-tone={trendBadge.tone}>
                    <Icon name={trendBadge.icon} size={13} />
                    {trendBadge.label}
                  </span>
                )}
              </Row>
              <button
                className="fz-info-dot-btn"
                type="button"
                aria-label="Info status periode"
                aria-expanded={statusInfoOpen}
                onClick={() => setStatusInfoOpen((open) => !open)}
              >
                <Icon name="info" size={16} />
              </button>
            </Row>
            {statusInfoOpen && (
              <p className="fz-history-status-detail">
                {statusMeta.copy}
                {period.mode === 'bulan' ? ` ${comparisonCopy(comparison?.expense ?? null, previousLoading)}` : ''}
              </p>
            )}
          </Stack>

          {!report.complete && (
            <p className="fz-history-warning" role="status">
              Periode ini punya lebih dari 1000 transaksi di salah satu bulannya. Angka belum lengkap.
            </p>
          )}

          <Stack as="section" className="fz-card fz-history-chart-card fz-history-chart" gap={4}>
            <Stack gap={1}>
              <h2 className="fz-card-title">Pemasukan dan pengeluaran</h2>
              <p className="fz-card-meta">
                {period.label} · per {unitLabel}. {period.mode === 'bulan' ? 'Ringkasan harian bulan ini.' : 'Ketuk batang untuk melihat rincian.'}
              </p>
            </Stack>
            <PeriodBars data={buckets} granularity={period.granularity} onSelect={selectBucket} />
            {period.mode !== 'bulan' && activeBucket && (
              <p className="fz-chart-tooltip" role="status">
                <strong>{activeBucket.label}</strong>
                <span>Pemasukan {formatMoney(activeBucket.income)}</span>
                <span>Pengeluaran {formatMoney(activeBucket.expense)}</span>
              </p>
            )}
          </Stack>

          <Stack as="section" className="fz-card fz-history-thrift" gap={4}>
            <Row className="fz-card-top" justify="space-between" gap={2}>
              <h2 className="fz-card-title">Keborosan</h2>
              {period.mode === 'bulan' && !trendBadge && (
                <button
                  className="fz-info-dot-btn"
                  type="button"
                  aria-label="Info pembanding bulan lalu"
                  aria-expanded={statusInfoOpen}
                  onClick={() => setStatusInfoOpen((open) => !open)}
                >
                  <Icon name="info" size={16} />
                </button>
              )}
            </Row>
            <Row className="fz-history-status-pills" align="center" gap={2}>
              <span className="fz-status-chip" data-status={status}>
                <Icon name={statusMeta.icon} size={15} />
                {statusMeta.label}
              </span>
              {trendBadge && (
                <span className="fz-trend-pill" data-tone={trendBadge.tone}>
                  <Icon name={trendBadge.icon} size={13} />
                  {trendBadge.label}
                </span>
              )}
            </Row>
            <p className="fz-history-thrift-copy">{statusMeta.copy}</p>
            <p className="fz-card-meta">Hemat bila minimal 20% pemasukan tersisa.</p>
            {statusInfoOpen && period.mode === 'bulan' && !trendBadge && (
              <p className="fz-history-status-detail">
                {comparisonCopy(comparison?.expense ?? null, previousLoading)}
              </p>
            )}
            {report.biggestExpense ? (
              <Stack className="fz-history-biggest" gap={1}>
                <span className="fz-card-label">Pengeluaran terbesar</span>
                <strong>{report.biggestExpense.description ?? report.biggestExpense.categoryName ?? 'Pengeluaran'}</strong>
                <span className="fz-amount-expense">{formatMoney(report.biggestExpense.amount)}</span>
              </Stack>
            ) : (
              <p className="fz-empty-copy">Belum ada pengeluaran di periode ini.</p>
            )}
          </Stack>

          <Stack className="fz-history-side" gap={4}>
            <Stack as="section" className="fz-card fz-history-category" gap={4}>
              <h2 className="fz-card-title">Pengeluaran per kategori</h2>
              <CategoryBars slices={report.byCategory} emptyLabel="Belum ada pengeluaran di periode ini." />
            </Stack>

            <Stack as="section" className="fz-card fz-history-daily" gap={4}>
              <h2 className="fz-card-title">Pengeluaran harian</h2>
              <DailyExpenseChart
                daily={report.dailyExpense}
                average={report.averageDaily}
                label={period.label}
                emptyLabel="Belum ada pengeluaran harian di periode ini."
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

      {periodSheetOpen && (
        <Sheet onClose={() => setPeriodSheetOpen(false)} labelledBy="fz-period-title" panelClassName="fz-period-sheet">
          {(close) => (
            <>
              <div className="fz-sheet-handle" aria-hidden="true" />
              <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
                <Stack gap={1}>
                  <p className="fz-eyebrow">Riwayat</p>
                  <h2 className="fz-display" id="fz-period-title">Periode</h2>
                </Stack>
                <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
                  <Icon name="close" size={20} />
                </button>
              </Row>

              <Row className="fz-period-tabs" role="tablist" aria-label="Jenis periode">
                <button
                  className="fz-period-tab"
                  type="button"
                  role="tab"
                  aria-selected={periodTab === 'bulan'}
                  onClick={() => setPeriodTab('bulan')}
                >
                  Bulan
                </button>
                <button
                  className="fz-period-tab"
                  type="button"
                  role="tab"
                  aria-selected={periodTab === 'rentang'}
                  onClick={() => setPeriodTab('rentang')}
                >
                  Rentang
                </button>
              </Row>

              {periodTab === 'bulan' ? (
                <>
                  <Row className="fz-month-year-nav" justify="space-between" gap={2}>
                    <button
                      className="fz-icon-button"
                      type="button"
                      aria-label="Tahun sebelumnya"
                      onClick={() => setSheetYear((year) => year - 1)}
                    >
                      <Icon name="back" size={20} />
                    </button>
                    <strong aria-live="polite">{sheetYear}</strong>
                    <button
                      className="fz-icon-button"
                      type="button"
                      aria-label="Tahun berikutnya"
                      disabled={!canGoNextSheetYear}
                      onClick={() => {
                        if (canGoNextSheetYear) setSheetYear((year) => year + 1);
                      }}
                    >
                      <Icon name="chevron-right" size={20} />
                    </button>
                  </Row>
                  <Grid className="fz-month-grid" gap={2}>
                    {ID_MONTHS.map((name, index) => {
                      const value = monthValue(sheetYear, index);
                      const disabled = value > currentMonth;
                      return (
                        <button
                          key={name}
                          className="fz-month-option"
                          type="button"
                          aria-pressed={value === monthAnchor}
                          disabled={disabled}
                          onClick={() => {
                            setMonthAnchor(value);
                            setMode('bulan');
                            close();
                          }}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </Grid>
                </>
              ) : (
                <Stack className="fz-period-options" gap={2}>
                  <button
                    className="fz-period-option"
                    type="button"
                    onClick={() => {
                      setMode('7-hari');
                      close();
                    }}
                  >
                    7 hari terakhir
                  </button>
                  <button
                    className="fz-period-option"
                    type="button"
                    onClick={() => {
                      setMode('30-hari');
                      close();
                    }}
                  >
                    30 hari terakhir
                  </button>
                  <button
                    className="fz-period-option"
                    type="button"
                    onClick={() => {
                      setYearAnchor(currentYear);
                      setMode('tahun');
                      close();
                    }}
                  >
                    Tahun ini
                  </button>
                  <button
                    className="fz-period-option"
                    type="button"
                    aria-expanded={customRangeOpen}
                    onClick={() => setCustomRangeOpen(true)}
                  >
                    Pilih tanggal
                  </button>

                  {customRangeOpen && (
                    <Stack className="fz-period-custom" gap={3}>
                      <Grid className="fz-custom-range" gap={3}>
                        <DatePicker
                          label="Dari"
                          value={customFrom}
                          today={today}
                          onChange={chooseCustomFrom}
                          showQuickChips={false}
                        />
                        <DatePicker
                          label="Sampai"
                          value={customTo}
                          today={today}
                          onChange={chooseCustomTo}
                          showQuickChips={false}
                        />
                      </Grid>
                      <button
                        className="fz-primary-button"
                        type="button"
                        onClick={() => {
                          setMode('kustom');
                          close();
                        }}
                      >
                        Terapkan
                      </button>
                    </Stack>
                  )}
                </Stack>
              )}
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

function historyItemsFor(
  items: readonly Transaction[],
  categoryNames: Map<string, string>,
): HistoryItem[] {
  return items.map((item) => ({
    ...item,
    categoryName: categoryNames.get(item.categoryId),
    description: item.title,
  }));
}
