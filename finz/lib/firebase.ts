import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { createLocalFinzResponder, type FinzAgentRequest, type FinzAgentResponse, type FinzResponder } from './ai-agent.ts';
import { createFinzStorage, LocalStorageFinzAdapter, type FinzStorageState } from './storage.ts';

type RuntimeEnv = Record<string, string | boolean | undefined>;

export type FinzCloudMode = 'cloud' | 'local';

export interface FinzCloudSession {
  storage: LocalStorageFinzAdapter;
  userId: string;
  assistant: FinzResponder;
  mode: FinzCloudMode;
  statusMessage: string;
}

function environment(): RuntimeEnv {
  return ((import.meta as unknown as { env?: RuntimeEnv }).env ?? {});
}

function value(name: string): string | undefined {
  const candidate = environment()[name];
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : undefined;
}

/** Firebase web settings are public identifiers, unlike the Gemini key which stays in Cloud Functions. */
export function readFirebaseOptions(): FirebaseOptions | null {
  const apiKey = value('VITE_FIREBASE_API_KEY');
  const authDomain = value('VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = value('VITE_FIREBASE_PROJECT_ID');
  const appId = value('VITE_FIREBASE_APP_ID');
  if (!apiKey || !authDomain || !projectId || !appId) return null;

  const storageBucket = value('VITE_FIREBASE_STORAGE_BUCKET');
  const messagingSenderId = value('VITE_FIREBASE_MESSAGING_SENDER_ID');
  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
  };
}

function firebaseApp(options: FirebaseOptions): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(options);
}

function cloudSafeState(state: FinzStorageState): FinzStorageState {
  return { ...state };
}

function assignStateToUser(state: FinzStorageState, userId: string): FinzStorageState {
  return {
    ...state,
    transactions: state.transactions.map((item) => ({ ...item, userId })),
    categories: state.categories.map((item) => ({ ...item, userId })),
    goals: state.goals.map((item) => ({ ...item, userId })),
    chatLogs: state.chatLogs.map((item) => ({ ...item, userId })),
    aiActionLog: state.aiActionLog.map((item) => ({ ...item, userId })),
  };
}

class FirebaseSyncedStorage extends LocalStorageFinzAdapter {
  private readonly database: Firestore;
  private readonly userId: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(database: Firestore, userId: string) {
    super();
    this.database = database;
    this.userId = userId;
  }

  private reference() {
    return doc(this.database, 'users', this.userId, 'app', 'finz');
  }

  async hydrate(): Promise<void> {
    const remote = await getDoc(this.reference());
    const state = remote.data()?.state as FinzStorageState | undefined;
    if (state && typeof state === 'object' && Array.isArray(state.transactions)) {
      await this.replaceState(cloudSafeState(state));
      return;
    }
    // A previous local-only Finz install used a device identifier. On the first cloud
    // connection, make that single-device state belong to the authenticated Firebase user.
    await this.replaceState(assignStateToUser(await this.getState(), this.userId));
    await this.persist();
  }

  private async persist(): Promise<void> {
    const state = cloudSafeState(await this.getState());
    this.writeQueue = this.writeQueue
      .catch(() => undefined)
      .then(() => setDoc(this.reference(), { state, updatedAt: new Date().toISOString() }, { merge: true }));
    return this.writeQueue;
  }

  override async createTransactions(...args: Parameters<LocalStorageFinzAdapter['createTransactions']>) {
    const result = await super.createTransactions(...args);
    await this.persist();
    return result;
  }

  override async updateTransaction(...args: Parameters<LocalStorageFinzAdapter['updateTransaction']>) {
    const result = await super.updateTransaction(...args);
    await this.persist();
    return result;
  }

  override async deleteTransaction(...args: Parameters<LocalStorageFinzAdapter['deleteTransaction']>) {
    const result = await super.deleteTransaction(...args);
    await this.persist();
    return result;
  }

  override async upsertCategory(...args: Parameters<LocalStorageFinzAdapter['upsertCategory']>) {
    const result = await super.upsertCategory(...args);
    await this.persist();
    return result;
  }

  override async ensureDefaultCategories(...args: Parameters<LocalStorageFinzAdapter['ensureDefaultCategories']>) {
    const result = await super.ensureDefaultCategories(...args);
    await this.persist();
    return result;
  }

  override async createGoal(...args: Parameters<LocalStorageFinzAdapter['createGoal']>) {
    const result = await super.createGoal(...args);
    await this.persist();
    return result;
  }

  override async updateGoal(...args: Parameters<LocalStorageFinzAdapter['updateGoal']>) {
    const result = await super.updateGoal(...args);
    await this.persist();
    return result;
  }

  override async deleteCategory(...args: Parameters<LocalStorageFinzAdapter['deleteCategory']>) {
    const result = await super.deleteCategory(...args);
    await this.persist();
    return result;
  }

  override async deleteGoal(...args: Parameters<LocalStorageFinzAdapter['deleteGoal']>) {
    const result = await super.deleteGoal(...args);
    await this.persist();
    return result;
  }

  override async appendChatLog(...args: Parameters<LocalStorageFinzAdapter['appendChatLog']>) {
    const result = await super.appendChatLog(...args);
    await this.persist();
    return result;
  }

  override async appendAiAction(...args: Parameters<LocalStorageFinzAdapter['appendAiAction']>) {
    const result = await super.appendAiAction(...args);
    await this.persist();
    return result;
  }

  override async markAiActionUndone(...args: Parameters<LocalStorageFinzAdapter['markAiActionUndone']>) {
    const result = await super.markAiActionUndone(...args);
    await this.persist();
    return result;
  }
}

function localSession(message: string): FinzCloudSession {
  return {
    storage: createFinzStorage(),
    userId: 'fenty',
    assistant: createLocalFinzResponder(),
    mode: 'local',
    statusMessage: message,
  };
}

function isAgentResponse(value: unknown): value is FinzAgentResponse {
  return Boolean(value) && typeof value === 'object' && typeof (value as { message?: unknown }).message === 'string' && Array.isArray((value as { toolCalls?: unknown }).toolCalls);
}

/**
 * Uses Firebase anonymous auth + Firestore for a private cloud document and a callable
 * Cloud Function for AI. When Firebase is not configured, Finz remains usable locally.
 */
export async function createFinzCloudSession(): Promise<FinzCloudSession> {
  const options = readFirebaseOptions();
  if (!options) return localSession('Mode perangkat aktif. Hubungkan Firebase untuk sinkronisasi dan AI bawaan.');

  try {
    const app = firebaseApp(options);
    const auth = getAuth(app);
    const credential = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
    const userId = credential.user.uid;
    const storage = new FirebaseSyncedStorage(getFirestore(app), userId);
    await storage.hydrate();

    const region = value('VITE_FIREBASE_FUNCTIONS_REGION') ?? 'asia-southeast2';
    const askFinz = httpsCallable<Pick<FinzAgentRequest, 'message' | 'financialContext' | 'conversation'>, FinzAgentResponse>(getFunctions(app, region), 'finzAssistant', { timeout: 60_000 });
    const fallback = createLocalFinzResponder();
    const assistant: FinzResponder = {
      async respond(request) {
        try {
          const result = await askFinz({ message: request.message, financialContext: request.financialContext, conversation: request.conversation });
          if (!isAgentResponse(result.data)) throw new Error('Respons AI Finz tidak valid');
          return result.data;
        } catch (error) {
          console.warn('AI cloud Finz belum tersedia; memakai bantuan perangkat.', error);
          return fallback.respond(request);
        }
      },
    };

    return { storage, userId, assistant, mode: 'cloud', statusMessage: 'Tersinkron aman ke akun Finz di perangkat ini.' };
  } catch (error) {
    console.warn('Firebase Finz belum bisa dihubungkan.', error);
    return localSession('Koneksi cloud belum tersedia. Data baru tetap aman di perangkat ini.');
  }
}
