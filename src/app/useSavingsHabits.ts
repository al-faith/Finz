import { useEffect, useRef, useState } from 'react';

import { shiftDate } from '../design/dates.ts';
import { deriveMonthlyHabit, HABIT_WINDOW_DAYS, type SavingsGoal } from '../domain/savings.ts';
import type { FinanceRepository, Transaction } from '../data/repository';

export interface SavingsHabitsState {
  loading: boolean;
  habits: Record<string, number>;
  items: Transaction[];
  failed: boolean;
}

const EMPTY_STATE: SavingsHabitsState = { loading: false, habits: {}, items: [], failed: false };

export function useSavingsHabits(
  repository: FinanceRepository | null,
  goals: readonly SavingsGoal[],
  today: string,
): SavingsHabitsState {
  const [state, setState] = useState<SavingsHabitsState>(EMPTY_STATE);
  const goalsRef = useRef(goals);
  goalsRef.current = goals;
  const goalKey = goals
    .map((goal) => `${goal.id}:${goal.pocketWalletId ?? ''}`)
    .join(',');

  useEffect(() => {
    let active = true;
    if (!repository?.loadRange) {
      setState(EMPTY_STATE);
      return () => {
        active = false;
      };
    }

    setState((current) => ({ ...current, loading: true, failed: false }));
    const from = shiftDate(today, -(HABIT_WINDOW_DAYS - 1));
    repository.loadRange(from, today).then(
      (result) => {
        if (!active) return;
        const habits: Record<string, number> = {};
        for (const goal of goalsRef.current) {
          habits[goal.id] = deriveMonthlyHabit(result.items, goal.pocketWalletId ?? '', today);
        }
        setState({ loading: false, habits, items: result.items, failed: false });
      },
      () => {
        if (!active) return;
        const habits: Record<string, number> = {};
        for (const goal of goalsRef.current) habits[goal.id] = 0;
        setState({ loading: false, habits, items: [], failed: true });
      },
    );

    return () => {
      active = false;
    };
  }, [repository, today, goalKey]);

  return state;
}
