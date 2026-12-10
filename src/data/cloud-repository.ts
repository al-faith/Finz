import {
  collection,
  doc,
  getDocFromCache,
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

import type { Auth } from 'firebase/auth';
import { localDateString, monthKey } from '../design/dates.ts';
import { monthsInRange } from '../domain/history.ts';
import { clearCachedSnapshot, saveCachedSnapshot } from './snapshot-cache.ts';
import { buildSnapshot, toSnapshotTransaction } from './cloud-mapper.ts';
import type {
  AccountInfo,
  CreateGoalInput,
  CreateTransactionInput,
  CreateWalletInput,
  DepositToGoalInput,
  FinanceActions,
  FinanceRepository,
  FinanceState,
  FinanceSnapshot,
  MonthTransactions,
  WithdrawFromGoalInput,
} from './repository.ts';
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
  type NewTransaction,
  type SubcollectionName,
  type Transaction,
  type Wallet,
} from './v2/models.ts';

const ERROR_MESSAGE = 'Data belum bisa dimuat. Coba lagi.';
const MAX_MONTH_TRANSACTIONS = 1000;

type Snapshot = DocumentSnapshot | QuerySnapshot;

export interface CloudSubscribeOptions {
  includeMetadataChanges?: boolean;
}

export type CloudSubscribe = (
  reference: DocumentReference | Query,
  onNext: (snapshot: Snapshot) => void,
  onError: (error: Error) => void,
  options?: CloudSubscribeOptions,
) => Unsubscribe;

export interface CloudVisibilitySource {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface CloudRepositoryOptions {
  db: Firestore;
  uid: string;
  auth?: Auth;
  account?: AccountInfo;
  subscribe?: CloudSubscribe;
  now?: () => Date;
  visibility?: CloudVisibilitySource | null;
}

const defaultSubscribe: CloudSubscribe = (reference, onNext, onError, options) =>
  onSnapshot(
    reference as Query,
    { includeMetadataChanges: options?.includeMetadataChanges ?? false },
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
  readonly actions: FinanceActions;
  account?: AccountInfo;

  private readonly database: Firestore;
  private readonly uid: string;
  private readonly auth: Auth | null;
  private readonly subscribe: CloudSubscribe;
  private readonly now: () => Date;
  private readonly visibility: CloudVisibilitySource | null;
  private readonly listeners = new Set<(state: FinanceState) => void>();
  private readonly monthCache = new Map<string, Promise<MonthTransactions>>();

  private state: FinanceState = { status: 'loading' };
  private started = false;
  private runId = 0;
  private readySources = new Set<Source>();
  private otherUnsubscribes: Unsubscribe[] = [];
  private transactionUnsubscribe: Unsubscribe | null = null;
  private transactionMonth = '';
  private monthTruncated = false;
  private snapshotPendingWrites = false;
  private actionPendingWrites = 0;

  private profile: Profile | null = null;
  private wallets: Wallet[] = [];
  private categories: Category[] = [];
  private budgets: Budget[] = [];
  private goals: Goal[] = [];
  private transactions: Transaction[] = [];

  constructor(options: CloudRepositoryOptions) {
    this.database = options.db;
    this.uid = options.uid;
    this.auth = options.auth ?? null;
    this.account = options.account;
    this.subscribe = options.subscribe ?? defaultSubscribe;
    this.now = options.now ?? (() => new Date());
    this.visibility =
      options.visibility === undefined
        ? typeof document === 'undefined'
          ? null
          : (document as unknown as CloudVisibilitySource)
        : options.visibility;

    this.actions = {
      createWallet: (input) => this.track(this.writeWallet(input)),
      updateWallet: (id, name) => this.track(
        createFirestoreFinzDataStore(this.database)
          .updateWallet(this.uid, id, { name })
          .then(() => undefined),
      ),
      deleteWallet: (id) => this.track(
        createFirestoreFinzDataStore(this.database).deleteWallet(this.uid, id),
      ),
      createCategory: (input) => this.track(
        createFirestoreFinzDataStore(this.database)
          .createCategory(this.uid, input)
          .then(() => undefined),
      ),
      deleteCategory: (id) => this.track(
        createFirestoreFinzDataStore(this.database).deleteCategory(this.uid, id),
      ),
      upsertBudget: (input) => this.track(
        createFirestoreFinzDataStore(this.database)
          .upsertBudget(this.uid, input)
          .then(() => undefined),
      ),
      deleteBudget: (id) => this.track(
        createFirestoreFinzDataStore(this.database).deleteBudget(this.uid, id),
      ),
      createTransaction: (input) => this.track(this.writeTransaction(input)).then((id) => {
        this.monthCache.clear();
        return id;
      }),
      softDeleteTransaction: (id) => this.track(
        createFirestoreFinzDataStore(this.database).softDeleteTransaction(this.uid, id),
      ).then(() => {
        this.monthCache.clear();
      }),
      restoreTransaction: (id) => this.track(
        createFirestoreFinzDataStore(this.database).restoreTransaction(this.uid, id),
      ).then(() => {
        this.monthCache.clear();
      }),
      setDisplayName: (name) => this.track(
        createFirestoreFinzDataStore(this.database)
          .updateProfile(this.uid, { displayName: name.trim() || null })
          .then(() => undefined),
      ),
      grantAiConsent: () => this.track(
        createFirestoreFinzDataStore(this.database)
          .updateProfile(this.uid, { aiConsentAt: new Date().toISOString() })
          .then(() => undefined),
      ),
      recordAiAction: (input) => this.track(
        createFirestoreFinzDataStore(this.database).createAiActionLog(this.uid, input),
      ),
      listChatLogs: () => createFirestoreFinzDataStore(this.database).listChatLogs(this.uid),
      appendChatLog: (input) => this.track(
        createFirestoreFinzDataStore(this.database).createChatLog(this.uid, input),
      ),
      clearChatLogs: () => this.track(
        createFirestoreFinzDataStore(this.database).clearChatLogs(this.uid),
      ),
      createGoal: (input) => this.track(this.writeGoal(input)),
      depositToGoal: (input) => this.track(this.writeDeposit(input)).then((id) => {
        this.monthCache.clear();
        return id;
      }),
      withdrawFromGoal: (input) => this.track(this.writeWithdraw(input)).then((id) => {
        this.monthCache.clear();
        return id;
      }),
      closeGoal: (goalId, status) => this.track(
        createFirestoreFinzDataStore(this.database)
          .updateGoal(this.uid, goalId, { status })
          .then(() => undefined),
      ),
      deleteGoal: (goalId) => this.track(
        createFirestoreFinzDataStore(this.database).deleteGoal(this.uid, goalId),
      ),
      recomputeBalances: () => this.track(
        createFirestoreFinzDataStore(this.database)
          .recomputeBalances(this.uid)
          .then((adjusted) => ({ adjusted })),
      ),
      exportData: () => this.track(
        createFirestoreFinzDataStore(this.database).exportAll(this.uid),
      ),
      wipeAllData: (options) => this.track(
        createFirestoreFinzDataStore(this.database).wipeAllData(this.uid, options),
      ).then((res) => {
        this.monthCache.clear();
        clearCachedSnapshot();
        return res;
      }),
      ...(this.auth ? {
        linkGoogleAccount: async () => {
          const { linkAnonymousWithGoogle } = await import('../auth/google-auth.ts');
          const outcome = await linkAnonymousWithGoogle(this.auth!);
          if (outcome.kind === 'linked') {
            this.account = outcome.account;
            const currentName = this.profile?.displayName?.trim();
            const googleName = outcome.account.displayName?.trim();
            if ((!currentName || currentName === 'Sahabat') && googleName) {
              await createFirestoreFinzDataStore(this.database)
                .updateProfile(this.uid, { displayName: googleName })
                .catch(() => undefined);
            }
          }
          return outcome;
        },
        signInWithGoogle: async (usePendingCredential = false) => {
          const { signInWithGoogleAccount } = await import('../auth/google-auth.ts');
          clearCachedSnapshot();
          await signInWithGoogleAccount(this.auth!, usePendingCredential);
        },
        signOutAccount: async () => {
          const { signOutCurrentAccount } = await import('../auth/google-auth.ts');
          clearCachedSnapshot();
          await signOutCurrentAccount(this.auth!);
        },
      } : {}),
    };
  }

  private async writeGoal(input: CreateGoalInput): Promise<void> {
    await createFirestoreFinzDataStore(this.database).createGoal(this.uid, {
      title: input.name.trim(),
      targetAmount: input.targetAmount,
      deadline: input.deadline || null,
      status: 'active',
      deletedAt: null,
      version: 1,
    });
  }

  private async writeDeposit(input: DepositToGoalInput): Promise<string> {
    const created = await createFirestoreFinzDataStore(this.database).depositToGoal(
      this.uid,
      input.goalId,
      input.fromWalletId,
      input.amount,
      input.date || localDateString(),
    );
    return created.id;
  }

  private async writeWithdraw(input: WithdrawFromGoalInput): Promise<string> {
    const created = await createFirestoreFinzDataStore(this.database).withdrawFromGoal(
      this.uid,
      input.goalId,
      input.toWalletId,
      input.amount,
      input.date || localDateString(),
    );
    return created.id;
  }

  private track<T>(operation: Promise<T>): Promise<T> {
    this.actionPendingWrites += 1;
    this.emitReadyIfPossible();
    return operation.finally(() => {
      this.actionPendingWrites = Math.max(0, this.actionPendingWrites - 1);
      this.emitReadyIfPossible();
    });
  }

  private emitReadyIfPossible(): void {
    if (this.state.status === 'ready') this.emitReady();
  }

  private async writeWallet(input: CreateWalletInput): Promise<void> {
    const typeByKind: Record<CreateWalletInput['type'], Wallet['type']> = {
      Tunai: 'cash',
      Bank: 'bank',
      'E-wallet': 'ewallet',
    };
    await createFirestoreFinzDataStore(this.database).createWallet(this.uid, {
      name: input.name.trim(),
      type: typeByKind[input.type],
      balance: input.openingBalance,
      currency: 'IDR',
      color: '#d99a1e',
      icon: 'wallet',
      archived: false,
      sortOrder: 0,
      goalId: null,
      deletedAt: null,
      version: 1,
    });
  }

  private async writeTransaction(input: CreateTransactionInput): Promise<string> {
    const transfer = input.type === 'transfer';
    const transaction: NewTransaction = {
      type: input.type,
      amount: input.amount,
      walletId: input.walletId,
      toWalletId: transfer ? input.toWalletId ?? null : null,
      categoryId: transfer ? null : input.categoryId ?? null,
      note: input.description,
      date: input.date || localDateString(),
      source: input.source ?? 'manual',
      description: input.description,
      payment: null,
      deletedAt: null,
      version: 1,
    };
    const created = await createFirestoreFinzDataStore(this.database).createTransaction(this.uid, transaction);
    return created.id;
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

  async loadMonth(month: string): Promise<MonthTransactions> {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Bulan harus berformat YYYY-MM.');

    if (month === monthKey(this.now())) {
      if (this.state.status !== 'ready') throw new Error(ERROR_MESSAGE);
      return {
        items: structuredClone(this.state.data.transactions),
        truncated: this.state.monthTruncated,
      };
    }

    const cached = this.monthCache.get(month);
    if (cached) return cached;

    const request = createFirestoreFinzDataStore(this.database)
      .listMonthTransactions(this.uid, month)
      .then((result) => ({
        items: result.items.map(toSnapshotTransaction),
        truncated: result.truncated,
      }))
      .catch((error: unknown) => {
        this.monthCache.delete(month);
        throw error;
      });

    this.monthCache.set(month, request);
    return request;
  }

  async loadRange(from: string, to: string): Promise<MonthTransactions> {
    const entries = await Promise.all(monthsInRange(from, to).map((month) => this.loadMonth(month)));
    return {
      items: entries
        .flatMap((entry) => entry.items)
        .filter((item) => item.date >= from && item.date <= to),
      truncated: entries.some((entry) => entry.truncated),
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
      // Fast path for returning users: check IndexedDB local cache first (<10ms)
      // so we can attach live snapshots immediately without waiting on a blocking server round-trip.
      let cachedProfile: Profile | null = null;
      try {
        const cached = await getDocFromCache(doc(this.database, profilePath(this.uid)));
        if (cached.exists()) {
          cachedProfile = cached.data() as Profile;
        }
      } catch {
        cachedProfile = null;
      }
      if (runId !== this.runId) return;

      if (cachedProfile) {
        if (cachedProfile.deletionRequestedAt != null) {
          clearCachedSnapshot();
          this.emit({ status: 'wipe-pending' });
          return;
        }
        this.attachListeners(runId);
        return;
      }

      const store = createFirestoreFinzDataStore(this.database);
      const bootstrap = await store.ensureBootstrap(this.uid, null);
      if (runId !== this.runId) return;

      if (bootstrap.kind === 'wipe-pending') {
        clearCachedSnapshot();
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
    this.monthCache.clear();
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
    this.snapshotPendingWrites = false;
    this.actionPendingWrites = 0;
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
    this.monthCache.delete(month);
    const result = buildSnapshot({
      today: localDateString(this.now()),
      profile: {
        id: this.uid,
        displayName: this.profile?.displayName ?? null,
        aiConsentAt: this.profile?.aiConsentAt ?? null,
      },
      wallets: this.wallets,
      categories: this.categories,
      budgets: this.budgets,
      goals: this.goals,
      monthTransactions: this.transactions,
      truncated: this.monthTruncated,
    });
    saveCachedSnapshot(this.uid, result.snapshot, result.monthTruncated);
    this.emit({
      status: 'ready',
      data: result.snapshot,
      monthTruncated: result.monthTruncated,
      pendingWrites: this.snapshotPendingWrites || this.actionPendingWrites > 0,
    });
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
          const nextProfile = (snapshot as DocumentSnapshot).data() as Profile;
          if (nextProfile.deletionRequestedAt != null) {
            clearCachedSnapshot();
            this.teardownListeners();
            this.emit({ status: 'wipe-pending' });
            return;
          }
          this.profile = nextProfile;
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
    this.snapshotPendingWrites = false;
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
        this.snapshotPendingWrites = querySnapshot.metadata.hasPendingWrites;
        this.monthTruncated = querySnapshot.size > MAX_MONTH_TRANSACTIONS;
        this.transactions = documentList<Transaction>(querySnapshot).slice(0, MAX_MONTH_TRANSACTIONS);
        this.markReady('transactions', runId);
      },
      () => this.fail(runId),
      { includeMetadataChanges: true },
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
