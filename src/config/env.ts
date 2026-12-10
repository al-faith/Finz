export type RuntimeEnv = Record<string, string | boolean | undefined>;

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

function value(env: RuntimeEnv, name: string): string | undefined {
  const candidate = env[name];
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : undefined;
}

export function readFirebaseConfig(env: RuntimeEnv): FirebaseWebConfig | null {
  const apiKey = value(env, 'VITE_FIREBASE_API_KEY');
  const authDomain = value(env, 'VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = value(env, 'VITE_FIREBASE_PROJECT_ID');
  const appId = value(env, 'VITE_FIREBASE_APP_ID');
  if (!apiKey || !authDomain || !projectId || !appId) return null;

  const storageBucket = value(env, 'VITE_FIREBASE_STORAGE_BUCKET');
  const messagingSenderId = value(env, 'VITE_FIREBASE_MESSAGING_SENDER_ID');
  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
  };
}

export function hasFirebaseConfig(env: RuntimeEnv): boolean {
  return readFirebaseConfig(env) !== null;
}

export function useEmulator(env: RuntimeEnv): boolean {
  return value(env, 'VITE_USE_FIREBASE_EMULATOR') === 'true';
}

export function firebaseEmulatorHost(env: RuntimeEnv): string {
  return value(env, 'VITE_FIREBASE_EMULATOR_HOST') ?? '127.0.0.1';
}

export function readAiEndpoint(env: RuntimeEnv): string | null {
  const endpoint = value(env, 'VITE_FINZ_AI_ENDPOINT');
  if (!endpoint) return null;
  return endpoint.replace(/\/+$/, '');
}
