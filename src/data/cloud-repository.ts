import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

import { localDateString, monthKey } from '../design/dates.ts';
import { buildSnapshot } from './cloud-mapper.ts';
import type { FinanceRepository, FinanceState, FinanceSnapshot } from './repository.ts';
import { createFirestoreFinzDataStore } from './v2/firestore-store.ts';
import { monthBounds } from './v2/money.ts';
import {
  COLLECTIONS,
  profilePath,
  userCollectionPath,
  type Budget,
  type Category,
  type Goal,
  type Profile,
  type SubcollectionName,
  type Transaction,
  type Wallet,
} from './v2/models.ts';

const ERROR_MESSAGE = 'Data belum bisa dimuat. Coba lagi.';
const MAX_MONTH_TRANSACTIONS = 1000;

type Snapshot = DocumentSnapshot | QuerySnapshot;

export type CloudSubscribe = (
  reference: DocumentReference | Query,
  onNext: (snapshot: Snapshot) => void,
  onError: (error: Error) => void,
) => Unsubscribe;

export interface CloudVisibilitySource {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface CloudRepositoryOptions {
  db: Firestore;
  uid: string;
  subscribe?: CloudSubscribe;
  now?: () => Date;
  visibility?: CloudVisibilitySource | null;
}

const defaultSubscribe: CloudSubscribe = (reference, onNext, onError) =>
  onSnapshot(
    reference as Query,
    onNext as (snapshot: QuerySnapshot) => void,
    onError,
  );

function documentData<T>(snapshot: DocumentSnapshot): T {
  return { id: snapshot.id, ...(snapshot.data() as Record<string, unknown>) } as T;
}

function documentList<T>(snapshot: QuerySnapshot): T[] {
  return snapshot.docs.map((item) => documentData<T>(item));
}

type Source = 'profile' | 'wallets' | 'categories' | 'budgets' | 'goals' | 'transactions';

export class CloudRepository implements FinanceRepository {
  readonly mode = 'cloud' as const;

  private readonly database: Firestore;
  private readonly uid: string;
  private readonly subscribe: CloudSubscribe;
  private readonly now: () => Date;
  private readonly visibility: CloudVisibilitySource | null;
  private readonly listeners = new Set<(state: FinanceState) => void>();

  private state: FinanceState = { status: 'loading' };
  private started = false;
  private runId = 0;
  private readySources = new Set<Source>();
  private otherUnsubscribes: Unsubscribe[] = [];
  private transactionUnsubscribe: Unsubscribe | null = null;
  private transactionMonth = '';
  private monthTruncated = false;

  private profile: Profile | null = null;
  private wallets: Wallet[] = [];
  private categories: Category[] = [];
  private budgets: Budget[] = [];
  private goals: Goal[] = [];
  private transactions: Transaction[] = [];

  constructor(options: CloudRepositoryOptions) {
    this.database = options.db;
    this.uid = options.uid;
    this.subscribe = options.subscribe ?? defaultSubscribe;
    this.now = options.now ?? (() => new Date());
    this.visibility =
      options.visibility === undefined
        ? typeof document === 'undefined'
          ? null
          : (document as unknown as CloudVisibilitySource)
        : options.visibility;
  }

  watch(listener: (state: FinanceState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);

    if (!this.started) void this.start();

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  loadSnapshot(): Promise<FinanceSnapshot> {
    return new Promise((resolve, reject) => {
      let stop: () => void = () => undefined;
      let settled = false;
      stop = this.watch((state) => {
        if (settled) return;
        if (state.status === 'ready') {
          settled = true;
          stop();
          resolve(structuredClone(state.data));
        } else if (state.status === 'error') {
          settled = true;
          stop();
          reject(new Error(state.message));
        } else if (state.status === 'wipe-pending') {
          settled = true;
          stop();
          reject(new Error('Penghapusan data belum selesai.'));
        }
      });
    });
  }

  private async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    const runId = ++this.runId;

    try {
      const store = createFirestoreFinzDataStore(this.database);
      const bootstrap = await store.ensureBootstrap(this.uid, null);
      if (runId !== this.runId) return;

      if (bootstrap.kind === 'wipe-pending') {
        this.emit({ status: 'wipe-pending' });
        return;
      }

      this.attachListeners(runId);
    } catch {
      this.fail(runId);
    }
  }

  private stop(): void {
    this.started = false;
    this.runId += 1;
    this.teardownListeners();
    this.readySources = new Set();
    this.state = { status: 'loading' };
    this.profile = null;
    this.wallets = [];
    this.categories = [];
    this.budgets = [];
    this.goals = [];
    this.transactions = [];
    this.monthTruncated = false;
  }

  private teardownListeners(): void {
    for (const unsubscribe of this.otherUnsubscribes) unsubscribe();
    this.otherUnsubscribes = [];
    if (this.transactionUnsubscribe) {
      this.transactionUnsubscribe();
      this.transactionUnsubscribe = null;
    }
    this.visibility?.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private fail(runId: number): void {
    if (runId !== this.runId) return;
    this.runId += 1;
    this.teardownListeners();
    this.started = false;
    this.emit({ status: 'error', message: ERROR_MESSAGE });
  }

  private emit(state: FinanceState): void {
    this.state = state;
    for (const listener of [...this.listeners]) listener(state);
  }

  private markReady(source: Source, runId: number): void {
    if (runId !== this.runId) return;
    this.readySources.add(source);
    if (this.readySources.size === 6) this.emitReady();
  }

  private emitReady(): void {
    const month = monthKey(this.now());
    const result = buildSnapshot({
      today: localDateString(this.now()),
      profile: { id: this.uid, displayName: this.profile?.displayName ?? null },
      wallets: this.wallets,
      categories: this.categories,
      budgets: this.budgets,
      goals: this.goals,
      monthTransactions: this.transactions,
      truncated: this.monthTruncated,
    });
    this.emit({ status: 'ready', data: result.snapshot, monthTruncated: result.monthTruncated });
    if (month !== this.transactionMonth) this.transactionMonth = month;
  }

  private listenQuery<T>(
    source: Source,
    name: SubcollectionName,
    runId: number,
    apply: (items: T[]) => void,
  ): Unsubscribe {
    const reference = query(
      collection(this.database, userCollectionPath(this.uid, name)),
      where('deletedAt', '==', null),
    );
    return this.subscribe(
      reference,
      (snapshot) => {
        if (runId !== this.runId) return;
        apply(documentList<T>(snapshot as QuerySnapshot));
        this.markReady(source, runId);
      },
      () => this.fail(runId),
    );
  }

  private attachListeners(runId: number): void {
    this.readySources = new Set();
    this.otherUnsubscribes.push(
      this.subscribe(
        doc(this.database, profilePath(this.uid)),
        (snapshot) => {
          if (runId !== this.runId) return;
          if (!(snapshot as DocumentSnapshot).exists()) {
            this.fail(runId);
            return;
          }
          this.profile = (snapshot as DocumentSnapshot).data() as Profile;
          this.markReady('profile', runId);
        },
        () => this.fail(runId),
      ),
    );

    this.otherUnsubscribes.push(
      this.listenQuery<Wallet>('wallets', COLLECTIONS.wallets, runId, (items) => {
        this.wallets = items;
      }),
      this.listenQuery<Category>('categories', COLLECTIONS.categories, runId, (items) => {
        this.categories = items;
      }),
      this.listenQuery<Budget>('budgets', COLLECTIONS.budgets, runId, (items) => {
        this.budgets = items;
      }),
      this.listenQuery<Goal>('goals', COLLECTIONS.goals, runId, (items) => {
        this.goals = items;
      }),
    );

    this.attachTransactionListener(runId);
    this.visibility?.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private attachTransactionListener(runId: number): void {
    this.transactionUnsubscribe?.();
    this.transactionMonth = monthKey(this.now());
    this.monthTruncated = false;
    const { startDate, endDate } = monthBounds(`${this.transactionMonth}-01`);
    const reference = query(
      collection(this.database, userCollectionPath(this.uid, COLLECTIONS.transactions)),
      where('deletedAt', '==', null),
      where('date', '>=', startDate),
      where('date', '<=', endDate),
      orderBy('date', 'desc'),
      limit(MAX_MONTH_TRANSACTIONS + 1),
    );
    this.transactionUnsubscribe = this.subscribe(
      reference,
      (snapshot) => {
        if (runId !== this.runId) return;
        const querySnapshot = snapshot as QuerySnapshot;
        this.monthTruncated = querySnapshot.size > MAX_MONTH_TRANSACTIONS;
        this.transactions = documentList<Transaction>(querySnapshot).slice(0, MAX_MONTH_TRANSACTIONS);
        this.markReady('transactions', runId);
      },
      () => this.fail(runId),
    );
  }

  private readonly onVisibilityChange = (): void => {
    if (this.visibility?.visibilityState === 'hidden') return;
    const nextMonth = monthKey(this.now());
    if (nextMonth === this.transactionMonth) return;

    this.transactionMonth = nextMonth;
    this.transactions = [];
    this.monthTruncated = false;
    this.readySources.delete('transactions');
    this.attachTransactionListener(this.runId);
  };
}
