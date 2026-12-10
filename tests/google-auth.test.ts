import test from 'node:test';
import assert from 'node:assert/strict';

import {
  accountInfoFromUser,
  authErrorCode,
  mapGoogleAuthError,
} from '../src/auth/google-auth.ts';
import { getOrSignInAnonymousUser } from '../src/auth/auth-actions.ts';

test('accountInfoFromUser membaca status tamu dan akun Google dengan akurat', () => {
  assert.deepEqual(
    accountInfoFromUser({ uid: 'u1', email: null, displayName: null, isAnonymous: true }),
    { uid: 'u1', email: null, displayName: null, isAnonymous: true },
  );
  assert.deepEqual(
    accountInfoFromUser({ uid: 'u2', email: 'fenty@example.com', displayName: 'Fenty', isAnonymous: false }),
    { uid: 'u2', email: 'fenty@example.com', displayName: 'Fenty', isAnonymous: false },
  );
});

test('mapGoogleAuthError memetakan error Firebase Auth ke pesan bahasa Indonesia yang jelas', () => {
  assert.equal(authErrorCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
  assert.match(mapGoogleAuthError({ code: 'auth/popup-closed-by-user' }), /ditutup/i);
  assert.match(mapGoogleAuthError({ code: 'auth/popup-blocked' }), /pop-up/i);
  assert.match(mapGoogleAuthError({ code: 'auth/operation-not-allowed' }), /Firebase Console/i);
  assert.match(mapGoogleAuthError({ code: 'auth/unauthorized-domain' }), /Authorized domains/i);
  assert.match(mapGoogleAuthError({ code: 'auth/credential-already-in-use' }), /sudah pernah dipakai/i);
  assert.match(mapGoogleAuthError(new Error('unknown')), /belum berhasil/i);
});

test('getOrSignInAnonymousUser menunggu authStateReady agar sesi Google tidak tertimpa akun tamu', async () => {
  let readyCalled = false;
  const persistedGoogleUser = { uid: 'google-uid', isAnonymous: false, email: 'user@example.com' };
  const fakeAuth = {
    currentUser: null as unknown,
    async authStateReady() {
      readyCalled = true;
      this.currentUser = persistedGoogleUser;
    },
  };

  const session = await getOrSignInAnonymousUser(fakeAuth as unknown as Parameters<typeof getOrSignInAnonymousUser>[0]);
  assert.equal(readyCalled, true);
  assert.equal(session.user.uid, 'google-uid');
});
