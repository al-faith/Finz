import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider, getToken as getAppCheckToken, type AppCheck } from 'firebase/app-check';
import {
  connectAuthEmulator,
  EmailAuthProvider,
  GoogleAuthProvider,
  getAuth,
  linkWithCredential,
  linkWithPopup,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type AuthCredential,
  type User,
  type UserCredential,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import { createLocalFinzResponder, type FinzAgentResponse, type FinzResponder } from './ai-agent.ts';
import { createFirestoreFinzDataStore } from './data/firestore-store.ts';
import {
  createFinzStorage,
  FINZ_STORAGE_VERSION,
  LocalStorageFinzAdapter,
  type FinzStorageState,
} from './storage.ts';

type RuntimeEnv = Record<string, string | boolean | undefined>;

let appCheckInstance: AppCheck | undefined;
let firestoreInstance: Firestore | undefined;
let firestoreEmulatorConnected = false;
let authEmulatorConnected = false;

export type FinzCloudMode = 'cloud' | 'local';

export interface FinzAccount {
  uid: string;
  email: string | null;
  displayName: string | null;
  isAnonymous: boolean;
}

export interface FinzAuthActions {
  account: FinzAccount;
  linkEmail(email: string, password: string): Promise<void>;
  linkGoogle(): Promise<void>;
  signInEmail(email: string, password: string): Promise<void>;
  signInGoogle(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
}

export interface FinzCloudSession {
  storage: LocalStorageFinzAdapter;
  userId: string;
  assistant: FinzResponder;
  mode: FinzCloudMode;
  statusMessage: string;
  account: FinzAccount | null;
  auth: FinzAuthActions | null;
}

function environment(): RuntimeEnv {
  return ((import.meta as unknown as { env?: RuntimeEnv }).env ?? {});
}

function value(name: string): string | undefined {
  const candidate = environment()[name];
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : undefined;
}

function emulatorEnabled(): boolean {
  return value('VITE_USE_FIREBASE_EMULATOR') === 'true';
}

function emulatorHost(): string {
  return value('VITE_FIREBASE_EMULATOR_HOST') ?? '127.0.0.1';
}

/** Firestore persistence keeps writes available while offline and syncs them later. */
export function getFinzFirestore(app: FirebaseApp): Firestore {
  if (firestoreInstance) return firestoreInstance;
  try {
    firestoreInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    firestoreInstance = getFirestore(app);
  }
  if (emulatorEnabled() && !firestoreEmulatorConnected) {
    connectFirestoreEmulator(firestoreInstance, emulatorHost(), 8080);
    firestoreEmulatorConnected = true;
  }
  return firestoreInstance;
}

function connectAuthEmulatorIfNeeded(auth: Auth): void {
  if (!emulatorEnabled() || authEmulatorConnected) return;
  connectAuthEmulator(auth, `http://${emulatorHost()}:9099`, { disableWarnings: true });
  authEmulatorConnected = true;
}

/** Firebase web settings are public identifiers, unlike the Gemini key which stays in Cloudflare. */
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

function enableAppCheck(app: FirebaseApp): void {
  if (appCheckInstance || emulatorEnabled()) return;
  const siteKey = value('VITE_RECAPTCHA_SITE_KEY');
  if (!siteKey) return;
  const debugToken = value('VITE_FIREBASE_APPCHECK_DEBUG_TOKEN');
  if (debugToken) {
    (globalThis as typeof globalThis & { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
  }
  appCheckInstance = initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });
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

function emptyState(): FinzStorageState {
  return { version: FINZ_STORAGE_VERSION, transactions: [], categories: [], goals: [], chatLogs: [], aiActionLog: [] };
}

function accountFromUser(user: User): FinzAccount {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    isAnonymous: user.isAnonymous,
  };
}

function mergeUnique<T>(current: T[], incoming: T[], key: (item: T) => string | number): T[] {
  const merged = new Map<string | number, T>();
  for (const item of current) merged.set(key(item), item);
  for (const item of incoming) {
    const itemKey = key(item);
    if (!merged.has(itemKey)) merged.set(itemKey, item);
  }
  return [...merged.values()];
}

function mergeStates(current: FinzStorageState, incoming: FinzStorageState, userId: string): FinzStorageState {
  const owned = assignStateToUser(incoming, userId);
  return {
    version: FINZ_STORAGE_VERSION,
    transactions: mergeUnique(current.transactions, owned.transactions, (item) => item.id),
    categories: mergeUnique(current.categories, owned.categories, (item) => item.name),
    goals: mergeUnique(current.goals, owned.goals, (item) => item.id),
    chatLogs: mergeUnique(current.chatLogs, owned.chatLogs, (item) => item.id).slice(-500),
    aiActionLog: mergeUnique(current.aiActionLog, owned.aiActionLog, (item) => item.id).slice(0, 100),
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

  async mergeState(incoming: FinzStorageState): Promise<void> {
    const current = await this.getState();
    await this.replaceState(mergeStates(current, incoming, this.userId));
    await this.persist();
  }

  async clearLocal(): Promise<void> {
    await this.replaceState(emptyState());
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

async function mergeLocalStateIntoUser(app: FirebaseApp, state: FinzStorageState, uid: string): Promise<void> {
  const target = new FirebaseSyncedStorage(getFinzFirestore(app), uid);
  await target.hydrate();
  await target.mergeState(state);
}

function authErrorCode(error: unknown): string {
  return typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code) : '';
}

function reloadAfterAuth(): void {
  window.location.reload();
}

function createAuthActions(app: FirebaseApp, auth: Auth, storage: FirebaseSyncedStorage, user: User): FinzAuthActions {
  const rememberLocalState = async (): Promise<FinzStorageState | null> => (auth.currentUser?.isAnonymous ? storage.getState() : null);

  return {
    account: accountFromUser(user),
    async linkEmail(email, password) {
      const current = auth.currentUser;
      if (!current) throw new Error('Sesi Firebase tidak tersedia.');
      try {
        await linkWithCredential(current, EmailAuthProvider.credential(email.trim(), password));
      } catch (error) {
        const code = authErrorCode(error);
        if (code !== 'auth/email-already-in-use' && code !== 'auth/credential-already-in-use') throw error;
        const local = await rememberLocalState();
        await signInWithEmailAndPassword(auth, email.trim(), password);
        if (local) await mergeLocalStateIntoUser(app, local, auth.currentUser!.uid);
      }
      reloadAfterAuth();
    },
    async linkGoogle() {
      const current = auth.currentUser;
      if (!current) throw new Error('Sesi Firebase tidak tersedia.');
      try {
        await linkWithPopup(current, new GoogleAuthProvider());
      } catch (error) {
        const code = authErrorCode(error);
        const credential = (error as { credential?: AuthCredential }).credential;
        if (code !== 'auth/credential-already-in-use' || !credential) throw error;
        const local = await rememberLocalState();
        await signInWithCredential(auth, credential);
        if (local) await mergeLocalStateIntoUser(app, local, auth.currentUser!.uid);
      }
      reloadAfterAuth();
    },
    async signInEmail(email, password) {
      const local = await rememberLocalState();
      await signInWithEmailAndPassword(auth, email.trim(), password);
      if (local) await mergeLocalStateIntoUser(app, local, auth.currentUser!.uid);
      reloadAfterAuth();
    },
    async signInGoogle() {
      const local = await rememberLocalState();
      const result = await signInWithPopup(auth, new GoogleAuthProvider());
      if (local) await mergeLocalStateIntoUser(app, local, result.user.uid);
      reloadAfterAuth();
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth, email.trim());
    },
    async signOut() {
      await storage.clearLocal();
      await signOut(auth);
      reloadAfterAuth();
    },
  };
}

function localSession(message: string): FinzCloudSession {
  return {
    storage: createFinzStorage(),
    userId: 'fenty',
    assistant: createLocalFinzResponder(),
    mode: 'local',
    statusMessage: message,
    account: null,
    auth: null,
  };
}

function isAgentResponse(value: unknown): value is FinzAgentResponse {
  return Boolean(value) && typeof value === 'object' && typeof (value as { message?: unknown }).message === 'string' && Array.isArray((value as { toolCalls?: unknown }).toolCalls);
}

/**
 * Uses Firebase anonymous auth + Firestore for a private cloud document and a
 * Cloudflare Worker for AI. When Firebase is not configured, Finz remains usable locally.
 */
export async function createFinzCloudSession(): Promise<FinzCloudSession> {
  const options = readFirebaseOptions();
  if (!options) return localSession('Mode perangkat aktif. Hubungkan Firebase untuk sinkronisasi dan AI bawaan.');

  try {
    const app = firebaseApp(options);
    enableAppCheck(app);
    const auth = getAuth(app);
    connectAuthEmulatorIfNeeded(auth);
    const credential = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
    const userId = credential.user.uid;
    const database = getFinzFirestore(app);
    const storage = new FirebaseSyncedStorage(database, userId);
    await storage.hydrate();
    try {
      await createFirestoreFinzDataStore(database).ensureBootstrap(userId, credential.user.displayName);
    } catch (error) {
      console.warn('Bootstrap koleksi Finz belum bisa dijalankan. Pastikan Firestore Rules sudah dideploy.', error);
    }
    const account = accountFromUser(credential.user);
    const authActions = createAuthActions(app, auth, storage, credential.user);

    const endpoint = value('VITE_FINZ_AI_ENDPOINT');
    const fallback = createLocalFinzResponder();
    const assistant: FinzResponder = {
      async respond(request) {
        if (!endpoint) return fallback.respond(request);
        try {
          const token = await (auth.currentUser ?? credential.user).getIdToken();
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          };
          if (appCheckInstance) {
            const appCheckToken = await getAppCheckToken(appCheckInstance, false).then((result) => result.token).catch(() => undefined);
            if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;
          }
          const response = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({ message: request.message, financialContext: request.financialContext, conversation: request.conversation }),
          });
          if (!response.ok) throw new Error(`Finz AI Worker failed with ${response.status}`);
          const data: unknown = await response.json();
          if (!isAgentResponse(data)) throw new Error('Respons AI Finz tidak valid');
          return data;
        } catch (error) {
          console.warn('AI cloud Finz belum tersedia; memakai bantuan perangkat.', error);
          return fallback.respond(request);
        }
      },
    };

    const statusMessage = endpoint
      ? 'Tersinkron aman ke akun Finz di perangkat ini.'
      : 'Sinkronisasi aktif; endpoint AI cloud belum diatur.';
    return { storage, userId, assistant, mode: 'cloud', statusMessage, account, auth: authActions };
  } catch (error) {
    console.warn('Firebase Finz belum bisa dihubungkan.', error);
    return localSession('Koneksi cloud belum tersedia. Data baru tetap aman di perangkat ini.');
  }
}
