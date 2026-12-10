import type { FirebaseApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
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
} from 'firebase/auth';
import type { AuthStateBridge, FinzAccount, FinzAuthActions } from './types';

function accountFromUser(user: User): FinzAccount {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    isAnonymous: user.isAnonymous,
  };
}

function authErrorCode(error: unknown): string {
  return typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code) : '';
}

function reloadAfterAuth(): void {
  window.location.reload();
}

/**
 * Moved as-is from finz/lib/firebase.ts. The bridge replaces
 * FirebaseSyncedStorage so this module has no legacy imports.
 */
export function createAuthActions<State>(
  app: FirebaseApp,
  auth: Auth,
  bridge: AuthStateBridge<State>,
  user: User,
): FinzAuthActions {
  const rememberLocalState = async (): Promise<State | null> => (auth.currentUser?.isAnonymous ? bridge.getState() : null);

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
        if (local) await bridge.mergeLocalStateIntoUser(app, local, auth.currentUser!.uid);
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
        if (local) await bridge.mergeLocalStateIntoUser(app, local, auth.currentUser!.uid);
      }
      reloadAfterAuth();
    },
    async signInEmail(email, password) {
      const local = await rememberLocalState();
      await signInWithEmailAndPassword(auth, email.trim(), password);
      if (local) await bridge.mergeLocalStateIntoUser(app, local, auth.currentUser!.uid);
      reloadAfterAuth();
    },
    async signInGoogle() {
      const local = await rememberLocalState();
      const result = await signInWithPopup(auth, new GoogleAuthProvider());
      if (local) await bridge.mergeLocalStateIntoUser(app, local, result.user.uid);
      reloadAfterAuth();
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth, email.trim());
    },
    async signOut() {
      await bridge.clearLocal();
      await signOut(auth);
      reloadAfterAuth();
    },
  };
}

/** Wait for persisted Firebase Auth state first so Google sessions are never overwritten by a new guest session. */
export async function getOrSignInAnonymousUser(auth: Auth): Promise<{ user: User }> {
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
  }
  return auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
}
