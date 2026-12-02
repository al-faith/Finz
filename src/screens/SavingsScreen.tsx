import type { FinanceSnapshot } from '../data/repository';
import { formatMoney, formatMonthYear, getInitials } from '../design/format';
import { summarizeSavings, type SavingsStatus } from '../domain/savings';
import { PageHeader } from '../components/PageHeader';
import { Progress } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';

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
    <div className="fz-screen">
      <PageHeader
        eyebrow="Rencana"
        title="Tabungan"
        initials={getInitials(data.profile.displayName)}
        onOpenSettings={onSettings}
      />

      <a className="fz-savings-summary-card fz-number-card" href="#rencana-tabungan">
        <div className="fz-card-top">
          <span className="fz-card-label">Tabungan</span>
          <span className="fz-percent-pill">{savings.progress}%</span>
        </div>
        <h2 className="fz-card-title">{savings.activeCount} target aktif</h2>
        <div className="fz-card-figure">
          <p className="fz-card-amount">{formatMoney(savings.totalCollected)}</p>
          <span className="fz-card-support">dari {formatMoney(savings.totalTarget)}</span>
        </div>
        <Progress value={savings.progress} label={`Total tabungan ${savings.progress}%`} />
        <div className="fz-card-bottom">
          <span className="fz-card-link">Buka rencana tabungan <Icon name="chevron-right" size={16} /></span>
        </div>
      </a>

      <div className="fz-goal-list" id="rencana-tabungan">
        {savings.rows.map(({ goal, metrics }) => (
          <article className="fz-card fz-goal-card" key={goal.id}>
            <div className="fz-goal-head">
              <div>
                <h2 className="fz-section-title">{goal.name}</h2>
                <p className="fz-muted-small">
                  Tenggat {goal.deadline ? formatMonthYear(goal.deadline) : 'belum ditentukan'}
                </p>
              </div>
              <span className="fz-status">
                <Icon name={statusIcon(metrics.status)} size={12} /> {statusLabel(metrics.status)}
              </span>
            </div>
            <Progress value={metrics.progress} label={`${goal.name} ${metrics.progress}%`} />
            <div className="fz-goal-numbers">
              <span><strong>{formatMoney(goal.collected)}</strong><small>terkumpul</small></span>
              <span><strong>{formatMoney(metrics.remaining)}</strong><small>sisa</small></span>
              <span><strong>{formatMoney(metrics.suggestedMonthly)}</strong><small>saran / bulan</small></span>
            </div>
            {metrics.projectedDate && (
              <p className="fz-card-note">
                Proyeksi {formatMonthYear(metrics.projectedDate)} dari kebiasaan {formatMoney(goal.monthlyHabit)}/bulan.
              </p>
            )}
          </article>
        ))}
      </div>

      <p className="fz-footnote">Proyeksi dihitung dari kebiasaan setoranmu.</p>
    </div>
  );
}
