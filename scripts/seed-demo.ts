import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  type Auth,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

import { seedDemoData } from '../finz/lib/data/seed.ts';

function required(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Environment ${name} belum diisi.`);
  return value.trim();
}

function authCode(error: unknown): string {
  return typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code) : '';
}

async function signInOrCreate(auth: Auth, email: string, password: string): Promise<string> {
  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result.user.uid;
  } catch (error) {
    const code = authCode(error);
    if (code !== 'auth/user-not-found' && code !== 'auth/invalid-credential') throw error;
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      return result.user.uid;
    } catch (createError) {
      if (authCode(createError) === 'auth/email-already-in-use') {
        const result = await signInWithEmailAndPassword(auth, email, password);
        return result.user.uid;
      }
      throw createError;
    }
  }
}

async function main(): Promise<void> {
  const apiKey = required('VITE_FIREBASE_API_KEY');
  const authDomain = required('VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = required('VITE_FIREBASE_PROJECT_ID');
  const appId = required('VITE_FIREBASE_APP_ID');
  const email = required('SEED_EMAIL');
  const password = required('SEED_PASSWORD');
  const displayName = process.env.SEED_DISPLAY_NAME?.trim() || 'Demo Finz';
  const useEmulator = process.env.VITE_USE_FIREBASE_EMULATOR === 'true';
  const emulatorHost = process.env.VITE_FIREBASE_EMULATOR_HOST?.trim() || '127.0.0.1';

  const app = initializeApp({ apiKey, authDomain, projectId, appId });
  const auth = getAuth(app);
  const database = getFirestore(app);
  if (useEmulator) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(database, emulatorHost, 8080);
  }

  const uid = await signInOrCreate(auth, email, password);
  const result = await seedDemoData(database, uid, displayName);
  console.log(`Seed selesai untuk ${email} (${uid}).`);
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
