import { Icon, PageHeading } from './ui';

export function SettingsView({ cloudEnabled, statusMessage }: { cloudEnabled: boolean; statusMessage: string }) {
  return (
    <div className="finz-page">
      <PageHeading
        kicker="Privasi & perangkat"
        title="Pengaturan"
        subtitle="Finz dibuat agar kamu cukup mencatat dan bertanya—tanpa perlu mencari atau menempel API key sendiri."
      />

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
          Saat aktif, permintaan chat diproses oleh layanan Finz yang aman. Kunci AI dikelola di server dan tidak pernah diminta dari pengguna maupun disimpan di HP.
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
