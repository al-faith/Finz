import type { RuntimeEnv } from '../config/env.ts';
import {
  firebaseEmulatorHost,
  hasFirebaseConfig,
  useEmulator,
} from '../config/env.ts';
import { DEMO_SNAPSHOT } from './demo-data.ts';
import { InMemoryFinanceRepository } from './in-memory-repository.ts';
import type { FinanceRepository } from './repository.ts';

function environment(): RuntimeEnv {
  return ((import.meta as unknown as { env?: RuntimeEnv }).env ?? {});
}

export class CloudLoginError extends Error {
  readonly cause: unknown;

  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'CloudLoginError';
    this.cause = cause;
  }
}

export async function createFinanceRepository(
  env: RuntimeEnv = environment(),
): Promise<FinanceRepository> {
  if (!hasFirebaseConfig(env)) {
    return new InMemoryFinanceRepository(DEMO_SNAPSHOT);
  }

  const [
    { getFirebaseApp, getFirebaseAuth },
    { getOrSignInAnonymousUser },
    firestoreModule,
    { CloudRepository },
    { accountInfoFromUser },
  ] = await Promise.all([
    import('../auth/firebase.ts'),
    import('../auth/auth-actions.ts'),
    import('firebase/firestore'),
    import('./cloud-repository.ts'),
    import('../auth/google-auth.ts'),
  ]);

  const app = await getFirebaseApp(env);
  if (!app) throw new Error('Konfigurasi Firebase tidak lengkap.');
  const auth = await getFirebaseAuth(app, env);
  if (!auth) throw new Error('Konfigurasi Firebase tidak lengkap.');

  let session: Awaited<ReturnType<typeof getOrSignInAnonymousUser>>;
  try {
    session = await getOrSignInAnonymousUser(auth);
  } catch (error) {
    throw new CloudLoginError('Akun tamu belum bisa dibuat.', error);
  }

  const {
    connectFirestoreEmulator,
    getFirestore,
    initializeFirestore,
    memoryLocalCache,
    persistentLocalCache,
    persistentMultipleTabManager,
  } = firestoreModule;

  let database;
  try {
    database = initializeFirestore(app, {
      localCache:
        typeof indexedDB === 'undefined'
          ? memoryLocalCache()
          : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    try {
      database = initializeFirestore(app, { localCache: memoryLocalCache() });
    } catch {
      database = getFirestore(app);
    }
  }

  if (useEmulator(env)) {
    connectFirestoreEmulator(database, firebaseEmulatorHost(env), 8080);
  }

  return new CloudRepository({
    db: database,
    uid: session.user.uid,
    auth,
    account: accountInfoFromUser(session.user),
  });
}
