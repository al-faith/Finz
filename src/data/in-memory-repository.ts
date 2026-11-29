import type { FinanceRepository, FinanceSnapshot } from './repository';

export class InMemoryFinanceRepository implements FinanceRepository {
  constructor(private readonly snapshot: FinanceSnapshot) {}

  async loadSnapshot(): Promise<FinanceSnapshot> {
    return structuredClone(this.snapshot);
  }
}
