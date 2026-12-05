import { monthKey } from '../design/dates.ts';
import { DEMO_MONTHS } from './demo-data.ts';
import type { FinanceRepository, FinanceSnapshot, MonthTransactions } from './repository.ts';

export class InMemoryFinanceRepository implements FinanceRepository {
  readonly mode = 'demo' as const;
  private readonly snapshot: FinanceSnapshot;
  private readonly months: Record<string, MonthTransactions>;

  constructor(snapshot: FinanceSnapshot, months: Record<string, MonthTransactions> = DEMO_MONTHS) {
    this.snapshot = snapshot;
    this.months = months;
  }

  async loadSnapshot(): Promise<FinanceSnapshot> {
    return structuredClone(this.snapshot);
  }

  async loadMonth(month: string): Promise<MonthTransactions> {
    if (month === monthKey(this.snapshot.today)) {
      return { items: structuredClone(this.snapshot.transactions), truncated: false };
    }
    const result = this.months[month];
    return result ? structuredClone(result) : { items: [], truncated: false };
  }
}
