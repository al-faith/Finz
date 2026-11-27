import { useState, type FormEvent } from 'react';
import type { FinzAccount, FinzAuthActions } from '../../finz/lib/firebase.ts';
import { Icon, PageHeading } from './ui';

function authErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code) : '';
  if (code === 'auth/invalid-email') return 'Format email belum benar.';
  if (code === 'auth/missing-password') return 'Password wajib diisi.';
  if (code === 'auth/weak-password') return 'Password minimal 6 karakter.';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') return 'Email atau password tidak cocok.';
  if (code === 'auth/user-not-found') return 'Akun dengan email itu belum terdaftar.';
  if (code === 'auth/email-already-in-use') return 'Email itu sudah dipakai akun lain. Pilih "Masuk akun lama".';
  if (code === 'auth/popup-closed-by-user') return 'Jendela Google ditutup sebelum selesai.';
  if (code === 'auth/popup-blocked') return 'Popup Google diblokir browser. Izinkan popup lalu coba lagi.';
  if (code === 'auth/operation-not-allowed') return 'Metode masuk ini belum diaktifkan di Firebase Console.';
  if (code === 'auth/network-request-failed') return 'Koneksi bermasalah. Coba lagi.';
  if (code === 'auth/requires-recent-login') return 'Silakan masuk ulang untuk melanjutkan.';
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Coba lagi.';
}

export function SettingsView({
  cloudEnabled,
  statusMessage,
  account,
  auth,
  onToast,
}: {
  cloudEnabled: boolean;
  statusMessage: string;
  account: FinzAccount | null;
  auth: FinzAuthActions | null;
  onToast: (message: string) => void;
}) {
  const [email, setEmail] = useState(account?.email ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const run = async (label: string, action: () => Promise<void>) => {
    setBusy(label);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (caught) {
      setError(authErrorMessage(caught));
    } finally {
      setBusy('');
    }
  };

  const submitLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth) return;
    void run('link', () => auth.linkEmail(email, password));
  };

  const signInExisting = () => {
    if (!auth) return;
    void run('signin', () => auth.signInEmail(email, password));
  };

  const connectGoogle = () => {
    if (!auth) return;
    void run('google', () => auth.linkGoogle());
  };

  const signOutAccount = () => {
    if (!auth) return;
    void run('signout', () => auth.signOut());
  };

  const resetPassword = () => {
    if (!auth || !email.trim()) {
      setError('Isi email dulu untuk mengirim tautan pemulihan.');
      return;
    }
    void run('reset', async () => {
      await auth.resetPassword(email);
      setNotice('Tautan pemulihan sudah dikirim. Cek kotak masuk email.');
      onToast('Tautan pemulihan dikirim');
    });
  };

  return (
    <div className="finz-page">
      <PageHeading
        kicker="Privasi & perangkat"
        title="Pengaturan"
        subtitle="Finz dibuat agar kamu cukup mencatat dan bertanya—tanpa perlu mencari atau menempel API key sendiri."
      />

      <section className="finz-widget">
        <div className="finz-widget-head">
          <strong>Akun Finz</strong>
          <span className="finz-widget-note">
            {!account ? 'Cloud belum aktif' : account.isAnonymous ? 'Tamu' : 'Tersinkron'}
          </span>
        </div>
        {!account ? (
          <p className="finz-widget-foot">
            Aktifkan Firebase untuk menyinkronkan data ke HP dan laptop. Tanpa akun, Finz tetap berjalan di perangkat ini.
          </p>
        ) : account.isAnonymous ? (
          <div className="finz-auth">
            <p className="finz-widget-foot">
              Data saat ini tersimpan sebagai tamu. Hubungkan email atau Google agar data tidak hilang saat berganti perangkat.
            </p>
            <form className="finz-auth-form" onSubmit={submitLink}>
              <label>
                <span>Email</span>
                <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@email.com" />
              </label>
              <label>
                <span>Password</span>
                <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Minimal 6 karakter" />
              </label>
              <div className="finz-auth-actions">
                <button type="submit" className="finz-btn" disabled={Boolean(busy) || !email.trim() || !password}>
                  <Icon name="link" size={17} />
                  {busy === 'link' ? 'Menghubungkan…' : 'Hubungkan email'}
                </button>
                <button type="button" className="finz-btn ghost" disabled={Boolean(busy) || !email.trim() || !password} onClick={signInExisting}>
                  Masuk akun lama
                </button>
                <button type="button" className="finz-btn ghost" disabled={Boolean(busy)} onClick={connectGoogle}>
                  {busy === 'google' ? 'Membuka Google…' : 'Hubungkan Google'}
                </button>
              </div>
            </form>
            <div className="finz-auth-foot">
              <button type="button" className="finz-link" disabled={Boolean(busy)} onClick={resetPassword}>
                Lupa password?
              </button>
            </div>
          </div>
        ) : (
          <div className="finz-account">
            <div>
              <b>{account.displayName ?? account.email ?? 'Akun Finz'}</b>
              <small>{account.email ?? account.uid}</small>
            </div>
            <div className="finz-auth-actions">
              {account.email ? (
                <button type="button" className="finz-btn ghost" disabled={Boolean(busy)} onClick={resetPassword}>
                  Atur ulang password
                </button>
              ) : null}
              <button type="button" className="finz-btn ghost danger" disabled={Boolean(busy)} onClick={signOutAccount}>
                {busy === 'signout' ? 'Keluar…' : 'Keluar'}
              </button>
            </div>
          </div>
        )}
        {error ? <p className="finz-form-error" role="alert">{error}</p> : null}
        {notice ? <p className="finz-form-note" role="status">{notice}</p> : null}
      </section>

      <section className="finz-widget">
        <div className="finz-widget-head">
          <strong>Asisten AI Finz</strong>
          <span className="finz-widget-note">{cloudEnabled ? 'Aktif' : 'Mode perangkat'}</span>
        </div>
        <div className="finz-service-status" data-online={cloudEnabled}>
          <span className="finz-service-icon">
            <Icon name="spark" size={20} />
          </span>
          <div>
            <b>{cloudEnabled ? 'AI bawaan siap membantu' : 'AI cloud belum terhubung'}</b>
            <p>{statusMessage || 'Memeriksa status layanan Finz…'}</p>
          </div>
        </div>
        <p className="finz-widget-foot">
          Permintaan chat diproses oleh Cloudflare Worker. Kunci AI dikelola di server dan tidak pernah diminta dari pengguna maupun disimpan di HP. Free tier Gemini dapat memakai data untuk peningkatan layanan; sebelum rilis publik, layanan akan dipindah ke paid tier.
        </p>
      </section>

      <section className="finz-widget">
        <div className="finz-widget-head">
          <strong>Penyimpanan data</strong>
          <span className="finz-widget-note">{cloudEnabled ? 'Firebase' : 'Perangkat ini'}</span>
        </div>
        <p className="finz-widget-foot">
          {cloudEnabled
            ? 'Transaksi, anggaran, target, dan riwayat chat tersinkron ke ruang data Finz milikmu. Tidak ada pengguna lain yang dapat membacanya.'
            : 'Finz tetap bisa dipakai tanpa koneksi. Data tersimpan di perangkat ini sampai sinkronisasi Firebase diaktifkan.'}
        </p>
      </section>

      <section className="finz-widget">
        <div className="finz-widget-head">
          <strong>Pasang sebagai aplikasi</strong>
          <span className="finz-widget-note">PWA</span>
        </div>
        <p className="finz-widget-foot">
          Buka Finz di browser HP atau desktop, lalu pilih “Instal aplikasi” / “Tambahkan ke layar utama”. Finz akan terbuka seperti aplikasi mandiri.
        </p>
      </section>
    </div>
  );
}
