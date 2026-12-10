import {
  GoogleAuthProvider,
  linkWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type Auth,
  type AuthCredential,
  type User,
} from 'firebase/auth';

export interface AuthAccountInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  isAnonymous: boolean;
}

export type GoogleLinkOutcome =
  | { kind: 'linked'; account: AuthAccountInfo }
  | { kind: 'already-in-use'; message: string };

let pendingGoogleCredential: AuthCredential | null = null;

export function accountInfoFromUser(user: Pick<User, 'uid' | 'email' | 'displayName' | 'isAnonymous'>): AuthAccountInfo {
  return {
    uid: user.uid,
    email: user.email ?? null,
    displayName: user.displayName ?? null,
    isAnonymous: Boolean(user.isAnonymous),
  };
}

export function authErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code ?? '');
  }
  return '';
}

export function mapGoogleAuthError(error: unknown): string {
  const code = authErrorCode(error);
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Jendela masuk Google ditutup sebelum selesai.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser memblokir jendela masuk Google. Izinkan pop-up lalu coba lagi.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Masuk dengan Google belum diaktifkan di Firebase Console.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain ini belum terdaftar di Authorized domains Firebase.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet terputus. Coba lagi sebentar lagi.';
  }
  if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
    return 'Akun Google ini sudah pernah dipakai di Finz.';
  }
  if (code === 'auth/provider-already-linked') {
    return 'Akun ini sudah terhubung dengan Google.';
  }
  return 'Masuk dengan Google belum berhasil. Coba lagi.';
}

function makeGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export function clearPendingGoogleCredential(): void {
  pendingGoogleCredential = null;
}

export async function linkAnonymousWithGoogle(auth: Auth): Promise<GoogleLinkOutcome> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Sesi akun belum tersedia. Muat ulang halaman lalu coba lagi.');
  }
  if (!current.isAnonymous) {
    return { kind: 'linked', account: accountInfoFromUser(current) };
  }

  pendingGoogleCredential = null;
  try {
    const result = await linkWithPopup(current, makeGoogleProvider());
    return { kind: 'linked', account: accountInfoFromUser(result.user) };
  } catch (error) {
    const code = authErrorCode(error);
    if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
      try {
        pendingGoogleCredential = GoogleAuthProvider.credentialFromError(error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]);
      } catch {
        pendingGoogleCredential = null;
      }
      return {
        kind: 'already-in-use',
        message: 'Akun Google ini sudah pernah dipakai di Finz.',
      };
    }
    throw new Error(mapGoogleAuthError(error));
  }
}

export async function signInWithGoogleAccount(auth: Auth, usePending = false): Promise<AuthAccountInfo> {
  const credential = usePending ? pendingGoogleCredential : null;
  pendingGoogleCredential = null;

  if (credential) {
    try {
      const result = await signInWithCredential(auth, credential);
      return accountInfoFromUser(result.user);
    } catch {
      // Fall back to fresh popup if the cached OAuth token expired.
    }
  }

  try {
    const result = await signInWithPopup(auth, makeGoogleProvider());
    return accountInfoFromUser(result.user);
  } catch (error) {
    throw new Error(mapGoogleAuthError(error));
  }
}

export async function signOutCurrentAccount(auth: Auth): Promise<void> {
  pendingGoogleCredential = null;
  try {
    await signOut(auth);
  } catch (error) {
    throw new Error(mapGoogleAuthError(error));
  }
}
