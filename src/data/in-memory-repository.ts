import type { FinanceRepository, FinanceSnapshot } from './repository';

export class InMemoryFinanceRepository implements FinanceRepository {
  readonly mode = 'demo' as const;
  private readonly snapshot: FinanceSnapshot;

  constructor(snapshot: FinanceSnapshot) {
    this.snapshot = snapshot;
  }

  async loadSnapshot(): Promise<FinanceSnapshot> {
    return structuredClone(this.snapshot);
  }
}
