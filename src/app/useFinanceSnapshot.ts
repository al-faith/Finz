import { useEffect, useState } from 'react';
import type { FinanceRepository, FinanceSnapshot } from '../data/repository';

type SnapshotState =
  | { status: 'loading' }
  | { status: 'ready'; data: FinanceSnapshot }
  | { status: 'error'; message: string };

export function useFinanceSnapshot(repository: FinanceRepository): SnapshotState {
  const [state, setState] = useState<SnapshotState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    repository.loadSnapshot().then(
      (data) => {
        if (active) setState({ status: 'ready', data });
      },
      () => {
        if (active) setState({ status: 'error', message: 'Data demo belum bisa dimuat.' });
      },
    );
    return () => {
      active = false;
    };
  }, [repository]);

  return state;
}
