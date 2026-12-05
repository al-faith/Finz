import type { FinanceSnapshot } from '../data/repository';
import { formatMoney, formatMonthYear, getInitials } from '../design/format';
import { summarizeSavings, type SavingsStatus } from '../domain/savings';
import { PageHeader } from '../components/PageHeader';
import { Progress } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { Grid, Row, Stack } from '../components/layout';

function statusIcon(status: SavingsStatus): IconName {
  if (status === 'Di jalur') return 'check';
  if (status === 'Agak terlambat') return 'calendar';
  if (status === 'tanpa-proyeksi') return 'info';
  return 'help';
}

function statusLabel(status: SavingsStatus): string {
  return status === 'tanpa-proyeksi' ? 'Belum ada riwayat setoran' : status;
}

export function SavingsScreen({
  data,
  onSettings,
}: {
  data: FinanceSnapshot;
  onSettings: () => void;
}) {
  const savings = summarizeSavings(data.savingsGoals, data.today);

  return (
    <Stack className="fz-screen">
      <PageHeader
        eyebrow="Rencana"
        title="Tabungan"
        initials={getInitials(data.profile.displayName)}
        onOpenSettings={onSettings}
      />

      <a className="fz-savings-summary-card fz-number-card" href="#rencana-tabungan">
        <Stack gap={2}>
          <Row className="fz-card-top">
            <span className="fz-card-label">Tabungan</span>
            <span className="fz-percent-pill">{savings.progress}%</span>
          </Row>
          <h2 className="fz-card-title">{savings.activeCount} target aktif</h2>
          <Row className="fz-card-figure" align="baseline" gap={2}>
            <p className="fz-card-amount">{formatMoney(savings.totalCollected)}</p>
            <span className="fz-card-support">dari {formatMoney(savings.totalTarget)}</span>
          </Row>
          <Progress value={savings.progress} label={`Total tabungan ${savings.progress}%`} />
          <Row className="fz-card-bottom">
            <span className="fz-card-link">Buka rencana tabungan <Icon name="chevron-right" size={16} /></span>
          </Row>
        </Stack>
      </a>

      <Grid className="fz-goal-list" id="rencana-tabungan">
        {savings.rows.map(({ goal, metrics }) => (
          <Stack as="article" className="fz-card fz-goal-card" gap={3} key={goal.id}>
            <Row className="fz-goal-head" align="flex-start" justify="space-between" gap={3}>
              <Stack gap={1}>
                <h2 className="fz-section-title">{goal.name}</h2>
                <p className="fz-muted-small">
                  Tenggat {goal.deadline ? formatMonthYear(goal.deadline) : 'belum ditentukan'}
                </p>
              </Stack>
              <span className="fz-status">
                <Icon name={statusIcon(metrics.status)} size={12} /> {statusLabel(metrics.status)}
              </span>
            </Row>
            <Progress value={metrics.progress} label={`${goal.name} ${metrics.progress}%`} />
            <Grid className="fz-goal-numbers" gap={2}>
              <span><strong>{formatMoney(goal.collected)}</strong><small>terkumpul</small></span>
              <span><strong>{formatMoney(metrics.remaining)}</strong><small>sisa</small></span>
              <span><strong>{formatMoney(metrics.suggestedMonthly)}</strong><small>saran / bulan</small></span>
            </Grid>
            {metrics.projectedDate && (
              <p className="fz-card-note">
                Proyeksi {formatMonthYear(metrics.projectedDate)} dari kebiasaan {formatMoney(goal.monthlyHabit)}/bulan.
              </p>
            )}
          </Stack>
        ))}
      </Grid>

      <p className="fz-footnote">Proyeksi dihitung dari kebiasaan setoranmu.</p>
    </Stack>
  );
}
