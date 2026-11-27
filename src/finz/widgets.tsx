import { Fragment } from 'react';
import type {
  FinancialAnalysis,
  FinzChartWidget,
  FinzTableWidget,
  GoalMutationResult,
  TransactionCardWidget,
  TransactionMutationResult,
} from '../../finz/lib/ai-tools.ts';
import type { StoredTransaction } from '../../finz/lib/storage.ts';
import { formatCompact, formatDate, formatRupiah } from './format';
import { EmptyState, Icon } from './ui';

const PALETTE = ['#6b5ce7', '#d98e68', '#c65b79', '#7c73e6', '#9b7fe5', '#6a9acf', '#e2a356', '#8a7198'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isAnalysis(value: unknown): value is FinancialAnalysis {
  return isRecord(value) && typeof value.income === 'number' && typeof value.expense === 'number' && typeof value.timeframe === 'string';
}

function isChart(value: unknown): value is FinzChartWidget {
  return isRecord(value) && value.widgetType === 'chart' && Array.isArray(value.datasets);
}

function isTable(value: unknown): value is FinzTableWidget {
  return isRecord(value) && value.widgetType === 'table' && Array.isArray(value.rows);
}

function isTransactionCard(value: unknown): value is TransactionCardWidget {
  return isRecord(value) && value.widgetType === 'transaction_card' && Array.isArray(value.transactions);
}

function isGoalResult(value: unknown): value is GoalMutationResult {
  return isRecord(value) && typeof value.message === 'string' && (value.status === 'created' || value.status === 'updated') && Boolean(value.goal || value.category);
}

function isMutationResult(value: unknown): value is TransactionMutationResult {
  return isRecord(value) && typeof value.message === 'string' && typeof value.status === 'string' && ['created', 'updated', 'deleted', 'confirmation_required', 'not_found', 'ambiguous'].includes(String(value.status));
}

export function ChartCard({ data }: { data: FinzChartWidget }) {
  const labels = data.labels;
  if (!labels.length) return <EmptyState icon="chart" title="Belum ada data grafik" body="Catat transaksi dulu agar Finz bisa membuat diagram." />;

  if (data.chartType === 'pie' || data.metric === 'category_spending') {
    const dataset = data.datasets[0];
    const values = dataset?.values ?? [];
    const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
    if (!total) return <EmptyState icon="chart" title="Belum ada pengeluaran" body="Pengeluaran per kategori akan muncul di sini." />;

    let cursor = 0;
    const segments = values.map((value, index) => {
      const start = cursor;
      cursor += (Math.max(0, value) / total) * 100;
      return `${PALETTE[index % PALETTE.length]} ${start}% ${cursor}%`;
    });

    return (
      <section className="finz-widget">
        <div className="finz-widget-head">
          <strong>{data.title}</strong>
          <span className="finz-widget-note">{dataset?.label ?? 'Pengeluaran'}</span>
        </div>
        <div className="finz-pie-layout">
          <div className="finz-pie" style={{ background: `conic-gradient(${segments.join(', ')})` }} aria-hidden="true">
            <span />
          </div>
          <ul className="finz-legend">
            {labels.map((label, index) => (
              <li key={`${label}-${index}`}>
                <i style={{ background: PALETTE[index % PALETTE.length] }} />
                <span>{label}</span>
                <b>{formatRupiah(values[index] ?? 0)}</b>
                <small>{Math.round(((values[index] ?? 0) / total) * 100)}%</small>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  if (data.chartType === 'line') {
    const width = 640;
    const height = 240;
    const padX = 34;
    const padY = 26;
    const allValues = data.datasets.flatMap((dataset) => dataset.values);
    const max = Math.max(1, ...allValues);
    const step = labels.length > 1 ? (width - padX * 2) / (labels.length - 1) : 0;
    const labelEvery = Math.max(1, Math.ceil(labels.length / 12));
    const pointFor = (value: number, index: number) => ({
      x: padX + index * step,
      y: height - padY - (Math.max(0, value) / max) * (height - padY * 2),
    });

    return (
      <section className="finz-widget">
        <div className="finz-widget-head">
          <strong>{data.title}</strong>
          <span className="finz-widget-note">{formatCompact(max)} maks</span>
        </div>
        <div className="finz-line">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={data.title}>
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
              <line key={ratio} x1={padX} x2={width - padX} y1={height - padY - ratio * (height - padY * 2)} y2={height - padY - ratio * (height - padY * 2)} className="finz-grid-line" />
            ))}
            {data.datasets.map((dataset, datasetIndex) => {
              const points = dataset.values.map((value, index) => pointFor(value, index));
              return (
                <g key={`${dataset.label}-${datasetIndex}`}>
                  <polyline points={points.map((point) => `${point.x},${point.y}`).join(' ')} fill="none" stroke={PALETTE[datasetIndex % PALETTE.length]} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
                  {points.map((point, index) => (
                    <circle key={index} cx={point.x} cy={point.y} r={2.8} fill={PALETTE[datasetIndex % PALETTE.length]}>
                      <title>{`${dataset.label} ${labels[index]}: ${formatRupiah(dataset.values[index] ?? 0)}`}</title>
                    </circle>
                  ))}
                </g>
              );
            })}
            {labels.map((label, index) =>
              index % labelEvery === 0 ? (
                <text key={`${label}-${index}`} x={padX + index * step} y={height - 6} textAnchor="middle" className="finz-axis">
                  {label}
                </text>
              ) : null,
            )}
          </svg>
        </div>
        <ChartLegend data={data} />
      </section>
    );
  }

  const max = Math.max(1, ...data.datasets.flatMap((dataset) => dataset.values));
  return (
    <section className="finz-widget">
      <div className="finz-widget-head">
        <strong>{data.title}</strong>
        <span className="finz-widget-note">{formatCompact(max)} maks</span>
      </div>
      <div className="finz-bars">
        {labels.map((label, index) => (
          <div className="finz-bar-col" key={`${label}-${index}`}>
            <div className="finz-bar-stack">
              {data.datasets.map((dataset, datasetIndex) => {
                const value = dataset.values[index] ?? 0;
                return (
                  <span
                    key={datasetIndex}
                    className="finz-bar"
                    data-tone={dataset.type}
                    style={{
                      height: `${(Math.max(0, value) / max) * 100}%`,
                      minHeight: value > 0 ? 3 : 0,
                      background: datasetIndex > 0 ? PALETTE[(datasetIndex + 2) % PALETTE.length] : undefined,
                    }}
                    title={`${dataset.label} ${label}: ${formatRupiah(value)}`}
                  />
                );
              })}
            </div>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <ChartLegend data={data} />
    </section>
  );
}

function ChartLegend({ data }: { data: FinzChartWidget }) {
  return (
    <div className="finz-chart-legend">
      {data.datasets.map((dataset, index) => {
        const color =
          data.chartType === 'line'
            ? PALETTE[index % PALETTE.length]
            : index > 0
              ? PALETTE[(index + 2) % PALETTE.length]
              : `var(--finz-${dataset.type === 'income' ? 'green' : dataset.type === 'budget' ? 'amber' : 'red'})`;
        return (
          <span key={`${dataset.label}-${index}`}>
            <i style={{ background: color }} />
            {dataset.label}
          </span>
        );
      })}
    </div>
  );
}

export function TableCard({ data }: { data: FinzTableWidget }) {
  return (
    <section className="finz-widget">
      <div className="finz-widget-head">
        <strong>{data.title}</strong>
        <span className="finz-widget-note">{data.rows.length} transaksi</span>
      </div>
      <div className="finz-table-wrap">
        <table className="finz-table">
          <thead>
            <tr>
              {data.columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td>{formatDate(row.date)}</td>
                <td>
                  <strong>{row.description}</strong>
                </td>
                <td>{row.category}</td>
                <td>{row.payment}</td>
                <td>
                  <span className="finz-pill" data-type={row.type}>
                    {row.type === 'income' ? 'Masuk' : 'Keluar'}
                  </span>
                </td>
                <td className="finz-amount" data-type={row.type}>
                  {row.type === 'income' ? '+' : '−'}
                  {formatRupiah(row.amount)}
                </td>
              </tr>
            ))}
            {!data.rows.length && (
              <tr>
                <td colSpan={data.columns.length}>Belum ada transaksi pada rentang ini.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="finz-totals">
        <span>
          Masuk <b>{formatRupiah(data.totals.income)}</b>
        </span>
        <span>
          Keluar <b>{formatRupiah(data.totals.expense)}</b>
        </span>
        <span>
          Selisih <b>{formatRupiah(data.totals.netCashFlow)}</b>
        </span>
      </div>
    </section>
  );
}

export function TransactionCard({ data }: { data: TransactionCardWidget }) {
  return (
    <section className="finz-widget finz-confirm">
      <div className="finz-widget-head">
        <strong>
          <span className="finz-check">
            <Icon name="check" size={14} />
          </span>
          {data.title}
        </strong>
      </div>
      <ul className="finz-tx-list">
        {data.transactions.map((transaction) => (
          <li key={`${transaction.id}-${transaction.createdAt}`}>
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
    </section>
  );
}

export function PendingDeleteCard({
  rows,
  busy,
  onConfirm,
  onCancel,
}: {
  rows: StoredTransaction[];
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <section className="finz-widget finz-confirm finz-pending">
      <div className="finz-widget-head">
        <strong>{rows.length} transaksi akan dihapus</strong>
        <span className="finz-widget-note">Belum ada yang berubah</span>
      </div>
      <TransactionRows rows={rows} />
      <div className="finz-confirm-actions">
        <button type="button" className="finz-btn ghost" onClick={onCancel} disabled={busy}>
          Batal
        </button>
        <button type="button" className="finz-btn danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'Menghapus…' : 'Konfirmasi hapus'}
        </button>
      </div>
    </section>
  );
}

export function AnalysisCard({ data }: { data: FinancialAnalysis }) {
  const metrics: Array<{ label: string; value: string; tone?: 'green' | 'red' | 'amber' }> = [
    { label: 'Saldo tersedia', value: formatRupiah(data.totalBalance) },
    { label: 'Pemasukan', value: formatRupiah(data.income), tone: 'green' },
    { label: 'Pengeluaran', value: formatRupiah(data.expense), tone: 'red' },
    { label: 'Arus kas bersih', value: formatRupiah(data.netCashFlow), tone: data.netCashFlow >= 0 ? 'green' : 'red' },
    { label: 'Rasio tabungan', value: data.savingsRate === null ? '—' : `${data.savingsRate}%`, tone: 'green' },
    { label: 'Rata-rata harian', value: formatRupiah(data.averageDailyExpense), tone: 'amber' },
    { label: 'Proyeksi bulan ini', value: formatRupiah(data.projectedMonthlyExpense), tone: 'amber' },
    { label: 'Dana aman', value: formatRupiah(data.safeSpendableAmount), tone: 'green' },
  ];

  return (
    <section className="finz-widget">
      <div className="finz-widget-head">
        <strong>Analisis keuangan · {data.timeframe}</strong>
        <span className="finz-widget-note">{data.transactionCount} transaksi</span>
      </div>
      <div className="finz-metric-grid">
        {metrics.map((metric) => (
          <div key={metric.label}>
            <small>{metric.label}</small>
            <b data-tone={metric.tone}>{metric.value}</b>
          </div>
        ))}
      </div>
      {data.largestExpenseCategory && (
        <p className="finz-widget-foot">
          Kategori pengeluaran terbesar: <b>{data.largestExpenseCategory.category}</b> ({formatRupiah(data.largestExpenseCategory.amount)}).
        </p>
      )}
    </section>
  );
}

export function MutationNotice({ data }: { data: TransactionMutationResult }) {
  const note = data.status === 'ambiguous'
    ? 'Perlu klarifikasi'
    : data.status === 'not_found'
      ? 'Tidak ditemukan'
      : data.status === 'confirmation_required'
        ? 'Perlu konfirmasi'
        : 'Selesai';
  return (
    <section className="finz-widget finz-notice" data-tone={data.status}>
      <div className="finz-widget-head">
        <strong>{data.message}</strong>
        <span className="finz-widget-note">{note}</span>
      </div>
      {data.transactions && data.transactions.length > 0 && <TransactionRows rows={data.transactions} />}
      {data.candidates && data.candidates.length > 0 && (
        <div className="finz-candidates">
          <p>Sebutkan salah satu transaksi dengan lebih spesifik:</p>
          <TransactionRows rows={data.candidates} />
        </div>
      )}
    </section>
  );
}

function TransactionRows({ rows }: { rows: StoredTransaction[] }) {
  return (
    <ul className="finz-tx-list">
      {rows.map((row) => (
        <li key={row.id}>
          <span className="finz-tx-icon">{row.description.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{row.description}</strong>
            <small>
              {formatDate(row.occurredAt)} · {row.category} · {row.payment}
            </small>
          </div>
          <b data-type={row.type}>
            {row.type === 'income' ? '+' : '−'}
            {formatRupiah(row.amount)}
          </b>
        </li>
      ))}
    </ul>
  );
}

export function GoalNotice({ data }: { data: GoalMutationResult }) {
  const progress = data.goal ? Math.min(100, Math.round((data.goal.currentAmount / data.goal.targetAmount) * 100)) : null;
  return (
    <section className="finz-widget finz-notice" data-tone="updated">
      <div className="finz-widget-head">
        <strong>{data.message}</strong>
      </div>
      {data.goal && (
        <div className="finz-goal-line">
          <span>
            {data.goal.title} · {formatRupiah(data.goal.currentAmount)} / {formatRupiah(data.goal.targetAmount)}
          </span>
          <b>{progress}%</b>
        </div>
      )}
    </section>
  );
}

export function WidgetPayloadView({
  payload,
  onUndo,
  undoneActions,
}: {
  payload: unknown;
  onUndo?: (actionId: string) => void;
  undoneActions?: ReadonlySet<string>;
}) {
  const items = Array.isArray(payload) ? payload : payload ? [payload] : [];
  if (!items.length) return null;
  return (
    <>
      {items.map((item, index) => {
        const actionId = isRecord(item) && typeof item.actionId === 'string' ? item.actionId : null;
        const undone = actionId ? undoneActions?.has(actionId) ?? false : false;
        const view = isChart(item)
          ? <ChartCard data={item} />
          : isTable(item)
            ? <TableCard data={item} />
            : isTransactionCard(item)
              ? <TransactionCard data={item} />
              : isAnalysis(item)
                ? <AnalysisCard data={item} />
                : isGoalResult(item)
                  ? <GoalNotice data={item} />
                  : isMutationResult(item)
                    ? <MutationNotice data={item} />
                    : null;
        if (!view) return null;
        return (
          <Fragment key={index}>
            {view}
            {actionId && onUndo && (
              <div className="finz-undo">
                <span>{undone ? 'Aksi ini sudah diurungkan.' : 'Aksi AI ini tercatat dan bisa diurungkan.'}</span>
                <button type="button" className="finz-link" onClick={() => onUndo(actionId)} disabled={undone}>
                  {undone ? 'Sudah diurungkan' : 'Urungkan'}
                </button>
              </div>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
