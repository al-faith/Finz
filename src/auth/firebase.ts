import type { FirebaseApp, FirebaseOptions } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import {
  firebaseEmulatorHost,
  readFirebaseConfig,
  useEmulator,
  type RuntimeEnv,
} from '../config/env.ts';

let authEmulatorConnected = false;
let firebaseAppInstance: FirebaseApp | null | undefined;

function environment(): RuntimeEnv {
  return ((import.meta as unknown as { env?: RuntimeEnv }).env ?? {});
}

/** Firebase web settings are public identifiers, unlike the Gemini key which stays in Cloudflare. */
export function readFirebaseOptions(env: RuntimeEnv = environment()): FirebaseOptions | null {
  const config = readFirebaseConfig(env);
  if (!config) return null;
  return {
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: config.appId,
    ...(config.storageBucket ? { storageBucket: config.storageBucket } : {}),
    ...(config.messagingSenderId ? { messagingSenderId: config.messagingSenderId } : {}),
  };
}

export async function firebaseApp(options: FirebaseOptions): Promise<FirebaseApp> {
  const { getApp, getApps, initializeApp } = await import('firebase/app');
  return getApps().length ? getApp() : initializeApp(options);
}

/** Lazily creates the default Firebase app; importing this module does not initialize Firebase. */
export async function getFirebaseApp(env: RuntimeEnv = environment()): Promise<FirebaseApp | null> {
  if (firebaseAppInstance !== undefined) return firebaseAppInstance;
  const options = readFirebaseOptions(env);
  firebaseAppInstance = options ? await firebaseApp(options) : null;
  return firebaseAppInstance;
}

async function connectAuthEmulatorIfNeeded(auth: Auth, env: RuntimeEnv): Promise<void> {
  if (!useEmulator(env) || authEmulatorConnected) return;
  const { connectAuthEmulator } = await import('firebase/auth');
  connectAuthEmulator(auth, `http://${firebaseEmulatorHost(env)}:9099`, { disableWarnings: true });
  authEmulatorConnected = true;
}

/** Lazily returns Auth for the default app and connects the emulator when configured. */
export async function getFirebaseAuth(
  app?: FirebaseApp | null,
  env: RuntimeEnv = environment(),
): Promise<Auth | null> {
  const target = app === undefined ? await getFirebaseApp(env) : app;
  if (!target) return null;
  const { getAuth } = await import('firebase/auth');
  const auth = getAuth(target);
  await connectAuthEmulatorIfNeeded(auth, env);
  return auth;
}
