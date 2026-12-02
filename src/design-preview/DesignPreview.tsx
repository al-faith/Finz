import { useState, type ReactNode } from 'react';
import { DEMO_SAVINGS_GOALS, DEMO_TODAY } from '../data/demo-data';
import { calculateSavingsGoal, summarizeSavings, type SavingsStatus } from '../domain/savings';
import { formatMoney, formatMonthYear } from '../design/format';
import { Icon, type IconName } from '../components/Icon';
import { Avatar, Progress } from '../components/ui';
import './design-preview.css';

function statusIcon(status: SavingsStatus): IconName {
  if (status === 'Di jalur') return 'check';
  if (status === 'Agak terlambat') return 'calendar';
  return 'help';
}

function StatusBar() {
  return (
    <div className="dp-status-bar" aria-hidden="true">
      <span>09.41</span>
      <span className="dp-status-signals">
        <span className="dp-signal-bars"><i /><i /><i /><i /></span>
        <span className="dp-signal-wifi" />
        <span className="dp-signal-battery" />
      </span>
    </div>
  );
}

function Phone({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    <div className="dp-frame">
      <div className="dp-frame-label">
        <strong>{label}</strong>
        <span>{note}</span>
      </div>
      <div className="dp-phone">
        <div className="dp-screen">{children}</div>
      </div>
    </div>
  );
}

function BottomNav({ active }: { active: 'home' | 'sen' | 'savings' }) {
  const items = [
    { id: 'home', label: 'Beranda', icon: 'home' as const },
    { id: 'transactions', label: 'Transaksi', icon: 'receipt' as const },
    { id: 'add', label: 'Catat', icon: 'plus' as const },
    { id: 'sen', label: 'Sen', icon: 'chat' as const },
    { id: 'savings', label: 'Tabungan', icon: 'target' as const },
  ];
  return (
    <nav className="dp-bottom-nav" aria-label="Navigasi pratinjau">
      {items.map((item) => item.id === 'add' ? (
        <button key={item.id} className="dp-nav-add" type="button" aria-label="Catat transaksi">
          <Icon name="plus" size={22} />
          <span>Catat</span>
        </button>
      ) : (
        <button
          key={item.id}
          className="dp-nav-item"
          type="button"
          aria-current={active === item.id ? 'page' : undefined}
        >
          <span className="nav-icon-badge">
            <Icon name={item.icon} size={20} active={active === item.id} />
          </span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function HomeNew() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  if (settingsOpen) {
    return <SettingsScreen onBack={() => setSettingsOpen(false)} />;
  }
  return (
    <>
      <StatusBar />
      <div className="dp-scroll">
        <header className="dp-home-head">
          <div>
            <p className="dp-eyebrow">Akun baru</p>
            <h1 className="dp-display dp-home-title">Mulai dari satu langkah kecil.</h1>
          </div>
          <Avatar onClick={() => setSettingsOpen(true)}>SA</Avatar>
        </header>

        <section className="dp-onboarding-card">
          <div className="dp-onboarding-meta">
            <span>0 dari 3 selesai</span>
            <span>± 2 menit</span>
          </div>
          <Progress value={8} label="Progres onboarding 0 dari 3" />
          <p className="dp-onboarding-copy">
            Tiga langkah ini cukup untuk membuat Finz terasa berguna sejak hari pertama.
          </p>
          <div className="dp-checklist">
            <div className="dp-check-item" data-active="true">
              <span className="dp-check-mark">1</span>
              <span>
                <strong>Tambah dompet pertama</strong>
                <small>Tunai, rekening, atau e-wallet.</small>
              </span>
              <Icon name="chevron-right" size={18} />
            </div>
            <div className="dp-check-item">
              <span className="dp-check-mark">2</span>
              <span>
                <strong>Catat transaksi pertama</strong>
                <small>Cukup nominal dan kategori.</small>
              </span>
            </div>
            <div className="dp-check-item">
              <span className="dp-check-mark">3</span>
              <span>
                <strong>Buat target tabungan</strong>
                <small>Tentukan tujuan dan tenggatnya.</small>
              </span>
            </div>
          </div>
          <button className="dp-button dp-button-primary dp-button-block" type="button">
            Tambah dompet
            <Icon name="plus" size={18} />
          </button>
        </section>

        <section className="dp-soft-note">
          <span className="dp-note-icon"><Icon name="chat" size={18} /></span>
          <p><strong>Belum perlu mengisi apa pun.</strong> Finz akan menampilkan ringkasan setelah ada transaksi pertama.</p>
        </section>
      </div>
      <BottomNav active="home" />
    </>
  );
}

function HomeDemo() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const savings = summarizeSavings(DEMO_SAVINGS_GOALS, DEMO_TODAY);
  const transactions = [
    { title: 'Makan siang', meta: 'Makan & minum · Tunai', amount: -38000, type: 'expense' as const, icon: 'arrow-down' as const },
    { title: 'Gaji bulan ini', meta: 'Pemasukan · Rekening', amount: 6500000, type: 'income' as const, icon: 'arrow-up' as const },
    { title: 'Listrik rumah', meta: 'Tagihan · Rekening', amount: -245000, type: 'expense' as const, icon: 'arrow-down' as const },
  ];
  if (settingsOpen) {
    return <SettingsScreen onBack={() => setSettingsOpen(false)} />;
  }
  return (
    <>
      <StatusBar />
      <div className="dp-scroll">
        <header className="dp-home-head dp-home-head-demo">
          <div>
            <p className="dp-eyebrow">Selamat pagi</p>
            <h1 className="dp-display dp-home-title">Halo, Sahabat.</h1>
          </div>
          <Avatar onClick={() => setSettingsOpen(true)}>SA</Avatar>
        </header>

        <section className="dp-balance-card">
          <div className="dp-balance-top">
            <span>Saldo tersedia</span>
            <span>3 dompet</span>
          </div>
          <p className="dp-balance-amount">{formatMoney(4820000)}</p>
          <p className="dp-balance-subline">Di tabungan {formatMoney(savings.totalCollected)}</p>
          <div className="dp-balance-foot">
            <span><i className="dp-dot dp-dot-income" /> Masuk bulan ini <strong>{formatMoney(6500000)}</strong></span>
            <span><i className="dp-dot dp-dot-expense" /> Keluar <strong>{formatMoney(1680000)}</strong></span>
          </div>
        </section>

        <div className="dp-action-row">
          <button className="dp-action-card" type="button">
            <span className="dp-icon-tile dp-icon-tile-kunyit"><Icon name="plus" size={20} /></span>
            <span><strong>Catat transaksi</strong><small>Pengeluaran, pemasukan, transfer</small></span>
          </button>
          <button className="dp-action-card" type="button">
            <span className="dp-icon-tile dp-icon-tile-soga"><Icon name="chat" size={20} /></span>
            <span><strong>Tanya Sen</strong><small>Minta ringkasan atau saran</small></span>
          </button>
        </div>

        <section className="dp-budget-card">
          <div className="dp-section-head">
            <div>
              <p className="dp-eyebrow">Anggaran bulan ini</p>
              <h2>Belanja harian</h2>
            </div>
            <span className="dp-badge">68%</span>
          </div>
          <Progress value={68} label="Anggaran belanja harian 68 persen" />
          <div className="dp-budget-meta">
            <span>{formatMoney(680000)} terpakai</span>
            <span>dari {formatMoney(1000000)}</span>
          </div>
        </section>

        <section className="dp-recent">
          <div className="dp-section-head">
            <h2>Aktivitas terakhir</h2>
            <button className="dp-link-button" type="button">Lihat semua</button>
          </div>
          <div className="dp-tx-list">
            {transactions.map((item) => (
              <div className="dp-tx-row" key={item.title}>
                <span className="dp-tx-icon" data-type={item.type}><Icon name={item.icon} size={18} /></span>
                <span className="dp-tx-copy">
                  <strong>{item.title}</strong>
                  <small>{item.meta}</small>
                </span>
                <span className="dp-tx-amount" data-type={item.type}>
                  {item.amount > 0 ? '+' : '−'}{formatMoney(Math.abs(item.amount))}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
      <BottomNav active="home" />
    </>
  );
}

function CatatSheet({ onClose }: { onClose?: () => void }) {
  return (
    <>
      <div className="dp-sheet-overlay" onClick={onClose} />
      <section className="dp-bottom-sheet" aria-label="Form catat transaksi">
        <div className="dp-sheet-handle" />
        <header className="dp-sheet-head">
          <div>
            <p className="dp-eyebrow">Catat manual</p>
            <h2 className="dp-display dp-sheet-title">Catat transaksi</h2>
          </div>
          <button className="dp-icon-button" type="button" aria-label="Tutup form" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </header>

        <div className="dp-sheet-body">
          <div className="dp-segment" role="group" aria-label="Jenis transaksi">
            <button type="button" aria-pressed="true">Pengeluaran</button>
            <button type="button" aria-pressed="false">Pemasukan</button>
            <button type="button" aria-pressed="false">Transfer</button>
          </div>

          <div className="dp-amount-field">
            <span>Nominal</span>
            <p><small>Rp</small> 24.000<span className="dp-caret" /></p>
          </div>

          <div className="dp-keypad" aria-label="Keypad nominal">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'].map((key) => (
              <button className="dp-key" type="button" key={key}>{key}</button>
            ))}
            <button className="dp-key dp-key-muted" type="button" aria-label="Hapus angka">
              <Icon name="backspace" size={20} />
            </button>
          </div>

          <div className="dp-field-group">
            <span className="dp-field-label">Kategori</span>
            <div className="dp-chip-row">
              {['Makan', 'Transport', 'Belanja', 'Tagihan', 'Lainnya'].map((chip, index) => (
                <button className="dp-chip" type="button" aria-pressed={index === 0} key={chip}>{chip}</button>
              ))}
            </div>
          </div>

          <div className="dp-form-rows">
            <button className="dp-form-row" type="button">
              <span><Icon name="wallet" size={18} /> Dompet</span>
              <strong>Tunai <Icon name="chevron-right" size={16} /></strong>
            </button>
            <button className="dp-form-row" type="button">
              <span><Icon name="calendar" size={18} /> Tanggal</span>
              <strong>Hari ini <Icon name="chevron-right" size={16} /></strong>
            </button>
            <button className="dp-form-row" type="button">
              <span><Icon name="note" size={18} /> Catatan</span>
              <strong>Makan siang <Icon name="chevron-right" size={16} /></strong>
            </button>
          </div>
        </div>

        <footer className="dp-sheet-footer">
          <button className="dp-button dp-button-primary dp-button-block" type="button">Simpan transaksi</button>
          <button className="dp-sen-shortcut" type="button">
            <Icon name="chat" size={16} /> Catat pakai Sen
          </button>
        </footer>
      </section>
    </>
  );
}

function CatatPreview() {
  return (
    <>
      <div className="dp-sheet-backdrop" aria-hidden="true">
        <HomeDemo />
      </div>
      <CatatSheet />
    </>
  );
}

function SenEmpty() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const cards = [
    { title: 'Catat transaksi', copy: 'Tulis atau ucapkan pengeluaranmu.', icon: 'plus' as const },
    { title: 'Tanya keuanganmu', copy: 'Lihat pola dan kebiasaan belanja.', icon: 'chart' as const },
    { title: 'Rencana tabungan', copy: 'Hitung setoran dan proyeksi.', icon: 'target' as const },
    { title: 'Ringkasan', copy: 'Rangkuman singkat bulan ini.', icon: 'list' as const },
  ];
  if (settingsOpen) {
    return <SettingsScreen onBack={() => setSettingsOpen(false)} />;
  }
  return (
    <>
      <StatusBar />
      <div className="dp-scroll dp-sen-screen">
        <header className="dp-sen-head">
          <div>
            <p className="dp-eyebrow">Sen · teman keuangan</p>
            <h1 className="dp-display dp-sen-title">Selamat pagi, Sahabat.</h1>
            <p className="dp-sen-lede">Mau mulai dari mana? Aku bisa bantu tanpa bikin repot.</p>
          </div>
          <Avatar onClick={() => setSettingsOpen(true)}>SA</Avatar>
        </header>

        <div className="dp-sen-grid">
          {cards.map((card) => (
            <button className="dp-sen-card" type="button" key={card.title}>
              <span className="dp-icon-tile dp-icon-tile-soft"><Icon name={card.icon} size={20} /></span>
              <strong>{card.title}</strong>
              <small>{card.copy}</small>
            </button>
          ))}
        </div>

        <div className="dp-ai-status">
          <span className="dp-status-mark" />
          <p><strong>Sen belum aktif.</strong> Catat manual tetap bisa.</p>
        </div>

        <div className="dp-composer">
          <div className="dp-composer-box">
            <input aria-label="Pesan untuk Sen" placeholder="Tulis pesan untuk Sen..." />
            {/* Disembunyikan sementara; menunggu fitur suara. */}
            <button className="dp-icon-button dp-mic-button" type="button" aria-label="Rekam suara" hidden><Icon name="mic" size={20} /></button>
            <button className="dp-send-button" type="button" aria-label="Kirim pesan"><Icon name="send" size={20} /></button>
          </div>
          <p className="dp-composer-note">Sen hanya membahas keuangan. Data yang dikirim ke AI bisa dipakai Google untuk perbaikan produk.</p>
        </div>
      </div>
      <BottomNav active="sen" />
    </>
  );
}

function SavingsList() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const summary = summarizeSavings(DEMO_SAVINGS_GOALS, DEMO_TODAY);
  if (settingsOpen) {
    return <SettingsScreen onBack={() => setSettingsOpen(false)} />;
  }
  return (
    <>
      <StatusBar />
      <div className="dp-scroll">
        <header className="dp-home-head">
          <div>
            <p className="dp-eyebrow">Rencana</p>
            <h1 className="dp-display dp-home-title">Tabungan</h1>
          </div>
          <Avatar onClick={() => setSettingsOpen(true)}>SA</Avatar>
        </header>

        <section className="dp-savings-summary">
          <p className="dp-eyebrow dp-eyebrow-on-soga">Total terkumpul</p>
          <p className="dp-savings-total dp-money">{formatMoney(summary.totalCollected)}</p>
          <div className="dp-savings-summary-meta">
            <span>{summary.activeCount} target aktif</span>
            <span>{summary.progress}% dari total target</span>
          </div>
          <Progress value={summary.progress} label={`Total tabungan ${summary.progress} persen dari target`} />
        </section>

        <div className="dp-section-head dp-goals-head">
          <h2>Target kamu</h2>
          <span className="dp-goals-count">{summary.activeCount} aktif</span>
        </div>

        <div className="dp-goal-list">
          {summary.rows.map(({ goal, metrics }) => (
            <article className="dp-goal-card" key={goal.id}>
              <div className="dp-goal-top">
                <div>
                  <h3>{goal.name}</h3>
                  <p className="dp-money">{formatMoney(goal.collected)} <span>dari {formatMoney(goal.target)}</span></p>
                </div>
                <div className="dp-goal-badges">
                  <span className="dp-goal-percent dp-money">{metrics.progress}%</span>
                  <span className="dp-goal-status">
                    <Icon name={statusIcon(metrics.status)} size={12} /> {metrics.status}
                  </span>
                </div>
              </div>
              <Progress value={metrics.progress} label={`${goal.name} ${metrics.progress} persen`} />
              <div className="dp-goal-facts">
                <span><small>Estimasi</small><strong>{metrics.projectedDate ? formatMonthYear(metrics.projectedDate) : 'Belum ada'}</strong></span>
                <span><small>Disarankan</small><strong className="dp-money">{formatMoney(metrics.suggestedMonthly)}/bln</strong></span>
              </div>
            </article>
          ))}
        </div>

        <button className="dp-button dp-button-primary dp-button-block dp-savings-create" type="button">
          <Icon name="plus" size={18} /> Buat target baru
        </button>
      </div>
      <BottomNav active="savings" />
    </>
  );
}

function SavingsEmpty() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  if (settingsOpen) {
    return <SettingsScreen onBack={() => setSettingsOpen(false)} />;
  }
  return (
    <>
      <StatusBar />
      <div className="dp-scroll">
        <header className="dp-home-head">
          <div>
            <p className="dp-eyebrow">Rencana</p>
            <h1 className="dp-display dp-home-title">Tabungan</h1>
          </div>
          <Avatar onClick={() => setSettingsOpen(true)}>SA</Avatar>
        </header>

        <section className="dp-savings-empty">
          <span className="dp-empty-icon"><Icon name="target" size={24} /></span>
          <h2 className="dp-display">Satu tujuan kecil sudah cukup untuk mulai.</h2>
          <button className="dp-button dp-button-primary dp-button-block" type="button">
            <Icon name="plus" size={18} /> Buat target pertama
          </button>
        </section>
      </div>
      <BottomNav active="savings" />
    </>
  );
}

function DepositSheet({
  goalName,
  suggestedMonthly,
  onClose,
}: {
  goalName: string;
  suggestedMonthly: number;
  onClose: () => void;
}) {
  return (
    <>
      <div className="dp-sheet-overlay" onClick={onClose} />
      <section className="dp-bottom-sheet dp-deposit-sheet" role="dialog" aria-label="Tambah setoran">
        <div className="dp-sheet-handle" />
        <header className="dp-sheet-head">
          <div>
            <p className="dp-eyebrow">{goalName}</p>
            <h2 className="dp-display dp-sheet-title">Tambah setoran</h2>
          </div>
          <button className="dp-icon-button" type="button" aria-label="Tutup form" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="dp-sheet-body">
          <div className="dp-amount-field">
            <span>Nominal</span>
            <p className="dp-money">{formatMoney(suggestedMonthly)}</p>
          </div>
          <div className="dp-keypad" aria-label="Keypad nominal setoran">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'].map((key) => (
              <button className="dp-key" type="button" key={key}>{key}</button>
            ))}
            <button className="dp-key dp-key-muted" type="button" aria-label="Hapus angka">
              <Icon name="backspace" size={20} />
            </button>
          </div>
          <div className="dp-form-rows">
            <button className="dp-form-row" type="button">
              <span><Icon name="wallet" size={18} /> Dompet</span>
              <strong>Tunai <Icon name="chevron-right" size={16} /></strong>
            </button>
            <button className="dp-form-row" type="button">
              <span><Icon name="calendar" size={18} /> Tanggal</span>
              <strong>Hari ini <Icon name="chevron-right" size={16} /></strong>
            </button>
            <button className="dp-form-row" type="button">
              <span><Icon name="note" size={18} /> Catatan</span>
              <strong>Setoran rutin <Icon name="chevron-right" size={16} /></strong>
            </button>
          </div>
        </div>
        <footer className="dp-sheet-footer">
          <button className="dp-button dp-button-primary dp-button-block" type="button">Simpan setoran</button>
        </footer>
      </section>
    </>
  );
}

function SavingsDetail() {
  const [depositOpen, setDepositOpen] = useState(false);
  const goal = DEMO_SAVINGS_GOALS[0];
  const metrics = calculateSavingsGoal(goal, DEMO_TODAY);
  const extraMonthly = 200_000;
  const fasterMonths = (metrics.projectedMonths ?? 0) - Math.ceil(metrics.remaining / (goal.monthlyHabit + extraMonthly));
  const history = [
    { label: 'Setoran bulan ini', date: '12 Nov', amount: goal.monthlyHabit },
    { label: 'Bulan lalu', date: '12 Okt', amount: goal.monthlyHabit },
    { label: 'Awal target', date: '2 Agu', amount: goal.collected - goal.monthlyHabit * 2 },
  ];
  return (
    <>
      <StatusBar />
      <div className="dp-scroll">
        <header className="dp-detail-head">
          <button className="dp-back-button" type="button" aria-label="Kembali ke Tabungan">
            <Icon name="back" size={20} />
          </button>
          <p className="dp-eyebrow">Target tabungan</p>
        </header>

        <h1 className="dp-display dp-detail-title">{goal.name}</h1>
        <div className="dp-status-chip">
          <Icon name={statusIcon(metrics.status)} size={16} />
          <span>{metrics.status}</span>
        </div>

        <section className="dp-detail-progress">
          <p className="dp-detail-percent dp-money">{metrics.progress}%</p>
          <p className="dp-money dp-detail-amount">{formatMoney(goal.collected)} <span>dari {formatMoney(goal.target)}</span></p>
          <Progress value={metrics.progress} label={`${goal.name} ${metrics.progress} persen terkumpul`} />
        </section>

        <div className="dp-detail-facts">
          <div>
            <small>Sisa</small>
            <strong className="dp-money">{formatMoney(metrics.remaining)}</strong>
          </div>
          <div>
            <small>Sisa waktu</small>
            <strong>{metrics.monthsRemaining} bulan</strong>
          </div>
          <div>
            <small>Proyeksi tercapai</small>
            <strong>{metrics.projectedDate ? formatMonthYear(metrics.projectedDate) : 'Belum ada'}</strong>
          </div>
          <div>
            <small>Tenggat</small>
            <strong>{formatMonthYear(goal.deadline)}</strong>
          </div>
        </div>

        <section className="dp-suggested">
          <span>Setoran disarankan</span>
          <strong className="dp-money">{formatMoney(metrics.suggestedMonthly)} <small>/ bulan</small></strong>
        </section>

        <section className="dp-history">
          <div className="dp-section-head">
            <h2>Riwayat setoran</h2>
            <span className="dp-goals-count">3 terakhir</span>
          </div>
          {history.map((item) => (
            <div className="dp-history-row" key={item.label}>
              <span><strong>{item.label}</strong><small>{item.date}</small></span>
              <span className="dp-money">{formatMoney(item.amount)}</span>
            </div>
          ))}
        </section>

        <button className="dp-button dp-button-primary dp-button-block dp-deposit-cta" type="button" onClick={() => setDepositOpen(true)}>
          <Icon name="plus" size={18} /> Tambah setoran
        </button>

        <section className="dp-suggestion">
          <div className="dp-suggestion-head">
            <div>
              <p className="dp-eyebrow">Saran Sen</p>
              <h2>Bisa lebih cepat.</h2>
            </div>
            <span className="dp-icon-tile dp-icon-tile-soft"><Icon name="chat" size={20} /></span>
          </div>
          <p>Kalau jajan turun {formatMoney(extraMonthly)}/bulan, tercapai {fasterMonths} bulan lebih cepat.</p>
          <button className="dp-link-button dp-suggestion-link" type="button">
            <Icon name="chat" size={16} /> Bahas dengan Sen
          </button>
          <small>Saran saja. Tidak mengubah data tabunganmu.</small>
        </section>
      </div>
      <BottomNav active="savings" />
      {depositOpen && (
        <DepositSheet
          goalName={goal.name}
          suggestedMonthly={metrics.suggestedMonthly}
          onClose={() => setDepositOpen(false)}
        />
      )}
    </>
  );
}

function DepositPreview() {
  const goal = DEMO_SAVINGS_GOALS[0];
  const metrics = calculateSavingsGoal(goal, DEMO_TODAY);
  return (
    <>
      <div className="dp-sheet-backdrop" aria-hidden="true">
        <SavingsDetail />
      </div>
      <DepositSheet
        goalName={goal.name}
        suggestedMonthly={metrics.suggestedMonthly}
        onClose={() => {}}
      />
    </>
  );
}

function SettingsScreen({ onBack }: { onBack?: () => void }) {
  const appearances = ['Terang', 'Gelap', 'Ikuti perangkat'] as const;
  const [appearance, setAppearance] = useState<(typeof appearances)[number]>('Ikuti perangkat');
  return (
    <>
      <StatusBar />
      <div className="dp-scroll dp-settings">
        <header className="dp-settings-head">
          <button className="dp-back-button" type="button" aria-label="Kembali" onClick={onBack}>
            <Icon name="back" size={20} />
          </button>
          <div>
            <p className="dp-eyebrow">Akun &amp; aplikasi</p>
            <h1 className="dp-display dp-settings-title">Pengaturan</h1>
          </div>
        </header>

        <div className="dp-settings-stack">
          <section className="dp-settings-card">
            <div className="dp-settings-card-head">
              <span className="dp-icon-tile dp-icon-tile-soft"><Icon name="user" size={20} /></span>
              <div>
                <h2>Akun</h2>
                <p>Sahabat · akun tamu</p>
              </div>
            </div>
            <div className="dp-settings-actions">
              <button className="dp-settings-row" type="button">
                <span><strong>Nama</strong><small>Sahabat</small></span>
                <Icon name="chevron-right" size={16} />
              </button>
              <button className="dp-settings-row" type="button">
                <span><strong>Tautkan email</strong><small>Simpan akun dan buka di perangkat lain.</small></span>
                <Icon name="mail" size={18} />
              </button>
              <button className="dp-settings-row" type="button">
                <span><strong>Tautkan Google</strong><small>Masuk cepat dengan akun Google.</small></span>
                <Icon name="user" size={18} />
              </button>
            </div>
          </section>

          <section className="dp-settings-card">
            <div className="dp-settings-card-head">
              <span className="dp-icon-tile dp-icon-tile-soft"><Icon name="chat" size={20} /></span>
              <div>
                <h2>Sen</h2>
                <p>Teman keuanganmu</p>
              </div>
            </div>
            <div className="dp-settings-status">
              <span className="dp-status-mark" />
              <p><strong>Sen belum aktif.</strong> Catat manual tetap bisa.</p>
            </div>
            <div className="dp-settings-actions">
              <button className="dp-settings-row" type="button">
                <span><strong>Persetujuan data</strong><small>Belum diminta. Muncul sebelum kamu memakai Sen.</small></span>
                <Icon name="shield" size={18} />
              </button>
              <button className="dp-settings-row" type="button">
                <span><strong>Memori Sen</strong><small>Lihat, ubah, atau hapus hal yang diingat Sen.</small></span>
                <Icon name="chevron-right" size={16} />
              </button>
            </div>
          </section>

          <section className="dp-settings-card">
            <div className="dp-settings-card-head">
              <span className="dp-icon-tile dp-icon-tile-soft"><Icon name="download" size={20} /></span>
              <div>
                <h2>Data</h2>
                <p>Salinan dan pembersihan</p>
              </div>
            </div>
            <div className="dp-settings-actions">
              <button className="dp-settings-row" type="button">
                <span><strong>Ekspor data</strong><small>Unduh salinan transaksi dan tabunganmu.</small></span>
                <Icon name="download" size={18} />
              </button>
              <button className="dp-settings-row dp-settings-danger" type="button">
                <span><strong>Hapus semua data</strong><small>Tindakan ini tidak bisa dibatalkan.</small></span>
                <Icon name="trash" size={18} />
              </button>
            </div>
          </section>

          <section className="dp-settings-card">
            <div className="dp-settings-card-head">
              <span className="dp-icon-tile dp-icon-tile-soft"><Icon name="sun" size={20} /></span>
              <div>
                <h2>Tampilan</h2>
                <p>Terang, gelap, atau ikuti perangkat.</p>
              </div>
            </div>
            <div className="dp-segment dp-settings-segment" role="group" aria-label="Pilihan tampilan">
              {appearances.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={appearance === item}
                  onClick={() => setAppearance(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          <section className="dp-settings-card">
            <div className="dp-settings-card-head">
              <span className="dp-icon-tile dp-icon-tile-soft"><Icon name="info" size={20} /></span>
              <div>
                <h2>Tentang</h2>
                <p>Finz 1.0 · pratinjau</p>
              </div>
            </div>
            <p className="dp-settings-about">Aplikasi keuangan pribadi dengan bantuan Sen.</p>
            <div className="dp-settings-actions">
              <button className="dp-settings-row" type="button">
                <span><strong>Privasi &amp; data</strong><small>Baca bagaimana data keuanganmu disimpan.</small></span>
                <Icon name="chevron-right" size={16} />
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function DesktopHome() {
  const [catatOpen, setCatatOpen] = useState(false);
  const savings = summarizeSavings(DEMO_SAVINGS_GOALS, DEMO_TODAY);
  const transactions = [
    { title: 'Makan siang', meta: 'Makan & minum · Tunai', amount: -38000, type: 'expense' as const, icon: 'arrow-down' as const },
    { title: 'Gaji bulan ini', meta: 'Pemasukan · Rekening', amount: 6500000, type: 'income' as const, icon: 'arrow-up' as const },
    { title: 'Listrik rumah', meta: 'Tagihan · Rekening', amount: -245000, type: 'expense' as const, icon: 'arrow-down' as const },
    { title: 'Transport', meta: 'Transport · Tunai', amount: -18000, type: 'expense' as const, icon: 'arrow-down' as const },
  ];
  const navItems = [
    { label: 'Beranda', icon: 'home' as const, active: true },
    { label: 'Transaksi', icon: 'receipt' as const, active: false },
    { label: 'Tabungan', icon: 'target' as const, active: false },
    { label: 'Sen', icon: 'chat' as const, active: false },
  ];
  return (
    <div className="dp-desktop">
      <aside className="dp-desktop-sidebar">
        <div className="dp-desktop-brand">
          <span className="dp-brand-mark">F</span>
          <span><strong>Finz</strong><small>Keuangan pribadi</small></span>
        </div>
        <nav className="dp-desktop-nav" aria-label="Navigasi desktop">
          {navItems.map((item) => (
            <button key={item.label} type="button" aria-current={item.active ? 'page' : undefined}>
              <span className="nav-icon-badge">
                <Icon name={item.icon} size={20} active={item.active} />
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <button className="dp-button dp-button-primary dp-button-block" type="button" onClick={() => setCatatOpen(true)}>
          <Icon name="plus" size={18} /> Catat transaksi
        </button>
        <div className="dp-desktop-side-foot">
          <button className="dp-desktop-profile" type="button">
            <Avatar>SA</Avatar>
            <span><strong>Sahabat</strong><small>Akun tamu</small></span>
          </button>
          <button className="dp-desktop-settings" type="button">
            <Icon name="settings" size={18} /> Pengaturan
          </button>
        </div>
      </aside>

      <main className="dp-desktop-main">
        <header className="dp-desktop-head">
          <div>
            <p className="dp-eyebrow">Beranda</p>
            <h1 className="dp-display dp-desktop-title">Selamat pagi, Sahabat.</h1>
            <p className="dp-desktop-lede">Ini ringkasan keuanganmu hari ini.</p>
          </div>
          <span className="dp-desktop-date">29 Nov 2026</span>
        </header>

        <section className="dp-balance-card dp-desktop-balance">
          <div className="dp-balance-top">
            <span>Saldo tersedia</span>
            <span>3 dompet</span>
          </div>
          <p className="dp-balance-amount">{formatMoney(4820000)}</p>
          <p className="dp-balance-subline">Di tabungan {formatMoney(savings.totalCollected)}</p>
          <div className="dp-balance-foot">
            <span><i className="dp-dot dp-dot-income" /> Masuk bulan ini <strong>{formatMoney(6500000)}</strong></span>
            <span><i className="dp-dot dp-dot-expense" /> Keluar <strong>{formatMoney(1680000)}</strong></span>
          </div>
        </section>

        <div className="dp-action-row">
          <button className="dp-action-card" type="button" onClick={() => setCatatOpen(true)}>
            <span className="dp-icon-tile dp-icon-tile-kunyit"><Icon name="plus" size={20} /></span>
            <span><strong>Catat transaksi</strong><small>Buka form manual</small></span>
          </button>
          <button className="dp-action-card" type="button">
            <span className="dp-icon-tile dp-icon-tile-soga"><Icon name="chat" size={20} /></span>
            <span><strong>Tanya Sen</strong><small>Minta ringkasan atau saran</small></span>
          </button>
        </div>

        <div className="dp-desktop-grid">
          <section className="dp-budget-card dp-desktop-budget">
            <div className="dp-section-head">
              <div>
                <p className="dp-eyebrow">Anggaran bulan ini</p>
                <h2>Belanja harian</h2>
              </div>
              <span className="dp-badge">68%</span>
            </div>
            <Progress value={68} label="Anggaran belanja harian 68 persen" />
            <div className="dp-budget-meta">
              <span>{formatMoney(680000)} terpakai</span>
              <span>dari {formatMoney(1000000)}</span>
            </div>
          </section>

          <section className="dp-desktop-activity">
            <div className="dp-section-head">
              <h2>Aktivitas terakhir</h2>
              <button className="dp-link-button" type="button">Lihat semua</button>
            </div>
            <div className="dp-tx-list">
              {transactions.map((item) => (
                <div className="dp-tx-row" key={item.title}>
                  <span className="dp-tx-icon" data-type={item.type}><Icon name={item.icon} size={18} /></span>
                  <span className="dp-tx-copy">
                    <strong>{item.title}</strong>
                    <small>{item.meta}</small>
                  </span>
                  <span className="dp-tx-amount" data-type={item.type}>
                    {item.amount > 0 ? '+' : '−'}{formatMoney(Math.abs(item.amount))}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      <aside className="dp-sen-panel">
        <header className="dp-sen-panel-head">
          <span className="dp-icon-tile dp-icon-tile-soft"><Icon name="chat" size={20} /></span>
          <div>
            <p className="dp-eyebrow">Sen</p>
            <h2>Teman keuanganmu</h2>
          </div>
        </header>
        <div className="dp-sen-panel-status">
          <span className="dp-status-mark" />
          <p><strong>Sen belum aktif.</strong> Catat manual tetap bisa.</p>
        </div>
        <div className="dp-sen-panel-card">
          <p className="dp-eyebrow">Mulai dari sini</p>
          <p>Tanya soal pengeluaran, anggaran, atau rencana tabunganmu.</p>
        </div>
        <div className="dp-sen-panel-prompts">
          <button type="button">Ringkas bulan ini</button>
          <button type="button">Cek anggaran</button>
          <button type="button">Rencana tabungan</button>
        </div>
        <div className="dp-sen-panel-composer">
          <input aria-label="Pesan untuk Sen" placeholder="Tulis pesan untuk Sen..." />
          <button type="button" aria-label="Kirim pesan"><Icon name="send" size={18} /></button>
        </div>
        <p className="dp-sen-panel-note">Sen hanya membahas keuangan.</p>
      </aside>

      {catatOpen && <CatatSheet onClose={() => setCatatOpen(false)} />}
    </div>
  );
}

export default function DesignPreview() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  return (
    <div className="design-preview" data-theme={theme}>
      <header className="dp-preview-header">
        <div>
          <p className="dp-eyebrow">Finz · pratinjau desain</p>
          <h1 className="dp-display dp-preview-title">Soga &amp; Kunyit, dimulai dari HP.</h1>
          <p className="dp-preview-lede">
            Layar HP 390 × 844 dan desktop 1280 dengan data demo netral. Pengaturan dibuka lewat avatar, bukan tab bar.
          </p>
        </div>
        <div className="dp-theme-control" role="group" aria-label="Tema pratinjau">
          <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>Terang</button>
          <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>Gelap</button>
        </div>
      </header>

      <main className="dp-frames">
        <Phone label="Beranda" note="Akun baru · checklist">
          <HomeNew />
        </Phone>
        <Phone label="Beranda" note="Data demo">
          <HomeDemo />
        </Phone>
        <Phone label="Catat transaksi" note="Bottom sheet · form manual">
          <CatatPreview />
        </Phone>
        <Phone label="Sen" note="Percakapan kosong">
          <SenEmpty />
        </Phone>
        <Phone label="Tabungan" note="Daftar target">
          <SavingsList />
        </Phone>
        <Phone label="Tabungan" note="Belum ada target">
          <SavingsEmpty />
        </Phone>
        <Phone label="Detail tabungan" note="Laptop">
          <SavingsDetail />
        </Phone>
        <Phone label="Tambah setoran" note="Sheet tabungan">
          <DepositPreview />
        </Phone>
        <Phone label="Pengaturan" note="Dari avatar">
          <SettingsScreen />
        </Phone>
        <div className="dp-desktop-frame">
          <div className="dp-frame-label">
            <strong>Beranda desktop</strong>
            <span>1280 px · sidebar + panel Sen</span>
          </div>
          <DesktopHome />
        </div>
      </main>
    </div>
  );
}

