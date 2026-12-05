import { amountFontClass, formatMoney } from '../design/format';
import { barScale, type CategorySlice } from '../domain/history';
import { Row, Stack } from './layout';

export interface MonthChartPoint {
  month: string;
  label: string;
  income: number;
  expense: number;
}

export function MonthlyBars({
  data,
  selected,
  onSelect,
}: {
  data: MonthChartPoint[];
  selected: string;
  onSelect: (month: string) => void;
}) {
  const width = 640;
  const height = 220;
  const top = 18;
  const bottom = 34;
  const side = 12;
  const plotHeight = height - top - bottom;
  const groupWidth = (width - side * 2) / Math.max(1, data.length);
  const barWidth = Math.min(30, groupWidth * 0.26);
  const gap = 4;
  const heights = barScale(data.flatMap((point) => [point.income, point.expense]), plotHeight);

  return (
    <Stack className="fz-chart-block" gap={3}>
      <Row className="fz-chart-legend" gap={4}>
        <span><i className="fz-chart-dot fz-chart-dot-income" /> Pemasukan</span>
        <span><i className="fz-chart-dot fz-chart-dot-expense" /> Pengeluaran</span>
      </Row>
      <svg
        className="fz-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Grafik batang pemasukan dan pengeluaran enam bulan terakhir"
      >
        {data.map((point, index) => {
          const center = side + groupWidth * (index + 0.5);
          const incomeHeight = heights[index * 2] ?? 0;
          const expenseHeight = heights[index * 2 + 1] ?? 0;
          const incomeX = center - barWidth - gap / 2;
          const expenseX = center + gap / 2;
          const incomeY = top + plotHeight - incomeHeight;
          const expenseY = top + plotHeight - expenseHeight;
          return (
            <g key={point.month} className={selected === point.month ? 'is-selected' : undefined}>
              <rect
                className="fz-chart-hit"
                x={side + groupWidth * index}
                y={top}
                width={groupWidth}
                height={plotHeight}
                role="button"
                tabIndex={0}
                aria-label={`Pilih ${point.label}`}
                aria-pressed={selected === point.month}
                onClick={() => onSelect(point.month)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  onSelect(point.month);
                }}
              />
              <rect
                key={`${point.month}-income-${point.income}`}
                className="fz-chart-bar fz-chart-bar-income"
                x={incomeX}
                y={incomeY}
                width={barWidth}
                height={incomeHeight}
                rx={5}
              />
              <rect
                key={`${point.month}-expense-${point.expense}`}
                className="fz-chart-bar fz-chart-bar-expense"
                x={expenseX}
                y={expenseY}
                width={barWidth}
                height={expenseHeight}
                rx={5}
              />
              <text className="fz-chart-label" x={center} y={height - 8} textAnchor="middle">{point.label}</text>
            </g>
          );
        })}
      </svg>
      <table className="fz-visually-hidden">
        <caption>Pemasukan dan pengeluaran enam bulan terakhir</caption>
        <thead>
          <tr><th scope="col">Bulan</th><th scope="col">Pemasukan</th><th scope="col">Pengeluaran</th></tr>
        </thead>
        <tbody>
          {data.map((point) => (
            <tr key={point.month}>
              <th scope="row">{point.label}</th>
              <td>{formatMoney(point.income)}</td>
              <td>{formatMoney(point.expense)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Stack>
  );
}

export function CategoryBars({ slices }: { slices: CategorySlice[] }) {
  if (slices.length === 0) {
    return <p className="fz-empty-copy">Belum ada pengeluaran bulan ini.</p>;
  }
  const max = Math.max(...slices.map((slice) => slice.amount), 1);
  return (
    <Stack className="fz-category-chart" gap={3}>
      {slices.map((slice) => (
        <Stack className="fz-category-row" gap={1} key={slice.name}>
          <Row justify="space-between" gap={3}>
            <strong>{slice.name}</strong>
            <span>{formatMoney(slice.amount)} · {slice.percent}%</span>
          </Row>
          <span className="fz-category-track">
            <span
              className="fz-category-fill"
              style={{ width: `${Math.max(2, (slice.amount / max) * 100)}%` }}
            />
          </span>
        </Stack>
      ))}
    </Stack>
  );
}

export function DailyExpenseChart({
  daily,
  average,
  label,
}: {
  daily: number[];
  average: number;
  label: string;
}) {
  if (daily.every((value) => value === 0)) {
    return <p className="fz-empty-copy">Belum ada pengeluaran harian bulan ini.</p>;
  }

  const width = 640;
  const height = 170;
  const top = 12;
  const bottom = 24;
  const side = 10;
  const plotWidth = width - side * 2;
  const plotHeight = height - top - bottom;
  const max = Math.max(1, average, ...daily);
  const point = (value: number, index: number) => {
    const x = side + (daily.length <= 1 ? plotWidth / 2 : (index / (daily.length - 1)) * plotWidth);
    const y = top + plotHeight - (value / max) * plotHeight;
    return { x, y };
  };
  const points = daily.map((value, index) => point(value, index));
  const averageY = top + plotHeight - (average / max) * plotHeight;

  return (
    <Stack className="fz-daily-chart" gap={2}>
      <svg
        className="fz-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Garis pengeluaran harian ${label}, rata-rata ${formatMoney(average)} per hari`}
      >
        <line
          className="fz-chart-average-line"
          x1={side}
          x2={width - side}
          y1={averageY}
          y2={averageY}
        />
        <polyline
          className="fz-chart-daily-line"
          points={points.map((item) => `${item.x},${item.y}`).join(' ')}
          fill="none"
        />
        <text className="fz-chart-axis-label" x={side} y={height - 6}>1</text>
        <text className="fz-chart-axis-label" x={width - side} y={height - 6} textAnchor="end">{daily.length}</text>
      </svg>
      <Row className="fz-daily-meta" justify="space-between" gap={2}>
        <span>Rata-rata harian</span>
        <strong className={amountFontClass(formatMoney(average))}>{formatMoney(average)}</strong>
      </Row>
    </Stack>
  );
}
