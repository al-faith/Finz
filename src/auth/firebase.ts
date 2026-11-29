import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';

type RuntimeEnv = Record<string, string | boolean | undefined>;

let authEmulatorConnected = false;
let firebaseAppInstance: FirebaseApp | null | undefined;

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

export function firebaseApp(options: FirebaseOptions): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(options);
}

/** Lazily creates the default Firebase app; importing this module does not initialize Firebase. */
export function getFirebaseApp(): FirebaseApp | null {
  if (firebaseAppInstance !== undefined) return firebaseAppInstance;
  const options = readFirebaseOptions();
  firebaseAppInstance = options ? firebaseApp(options) : null;
  return firebaseAppInstance;
}

function connectAuthEmulatorIfNeeded(auth: Auth): void {
  if (!emulatorEnabled() || authEmulatorConnected) return;
  connectAuthEmulator(auth, `http://${emulatorHost()}:9099`, { disableWarnings: true });
  authEmulatorConnected = true;
}

/** Lazily returns Auth for the default app and connects the emulator when configured. */
export function getFirebaseAuth(app: FirebaseApp | null = getFirebaseApp()): Auth | null {
  if (!app) return null;
  const auth = getAuth(app);
  connectAuthEmulatorIfNeeded(auth);
  return auth;
}
