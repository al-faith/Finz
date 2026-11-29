import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';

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

/**
 * The storage operations auth needs. The legacy FirebaseSyncedStorage can
 * implement this bridge until the old UI is removed.
 */
export interface AuthStateBridge<State = unknown> {
  getState(): Promise<State>;
  clearLocal(): Promise<void>;
  mergeLocalStateIntoUser(app: FirebaseApp, state: State, uid: string): Promise<void>;
}

export interface FinzAuthSession {
  app: FirebaseApp;
  auth: Auth;
  user: User;
  actions: FinzAuthActions;
}
