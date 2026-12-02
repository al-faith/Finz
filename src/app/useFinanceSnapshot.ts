import { useEffect, useState } from 'react';
import type { FinanceRepository, FinanceState } from '../data/repository';

export function useFinanceSnapshot(repository: FinanceRepository | null): FinanceState {
  const [state, setState] = useState<FinanceState>({ status: 'loading' });

  useEffect(() => {
    if (!repository) {
      setState({ status: 'loading' });
      return;
    }

    let active = true;
    setState({ status: 'loading' });

    if (repository.watch) {
      const stop = repository.watch((next) => {
        if (active) setState(next);
      });
      return () => {
        active = false;
        stop();
      };
    }

    repository.loadSnapshot().then(
      (data) => {
        if (active) setState({ status: 'ready', data, monthTruncated: false, pendingWrites: false });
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
