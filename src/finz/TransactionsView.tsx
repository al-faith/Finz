import { useMemo, useState, type FormEvent } from 'react';
import { PAYMENT_METHODS, TRANSACTION_CATEGORIES, type TransactionCategory, type TransactionType } from '../../finz/lib/db-schema.ts';
import type { CreateTransactionInput, StoredTransaction } from '../../finz/lib/storage.ts';
import { formatDate, formatRupiah, monthKey, monthName, todayKey } from './format';
import { EmptyState, Icon, PageHeading } from './ui';
import type { ViewId } from './FinzApp';

type TypeFilter = 'all' | 'income' | 'expense';

export function TransactionsView({
  transactions,
  onCreate,
  onDelete,
  onNavigate,
}: {
  transactions: StoredTransaction[];
  onCreate: (input: CreateTransactionInput) => Promise<void>;
  onDelete: (transaction: StoredTransaction) => Promise<void>;
  onNavigate: (view: ViewId) => void;
}) {
  const [month, setMonth] = useState('all');
  const [type, setType] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');
  const [deleting, setDeleting] = useState<number | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({
    description: '',
    amount: '',
    type: 'expense' as TransactionType,
    category: 'Makan & Minum' as TransactionCategory,
    payment: 'QRIS',
    occurredAt: todayKey(),
  });

  const months = useMemo(() => {
    const keys = new Set(transactions.map((transaction) => monthKey(transaction.occurredAt)));
    return [...keys].sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return transactions
      .filter((transaction) => month === 'all' || monthKey(transaction.occurredAt) === month)
      .filter((transaction) => type === 'all' || transaction.type === type)
      .filter((transaction) => !needle || `${transaction.description} ${transaction.category} ${transaction.payment} ${transaction.note ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id);
  }, [transactions, month, type, query]);

  const income = rows.filter((row) => row.type === 'income').reduce((sum, row) => sum + row.amount, 0);
  const expense = rows.filter((row) => row.type === 'expense').reduce((sum, row) => sum + row.amount, 0);

  const remove = async (transaction: StoredTransaction) => {
    const confirmed = window.confirm(`Hapus transaksi “${transaction.description}” sebesar ${formatRupiah(transaction.amount)}?`);
    if (!confirmed) return;
    setDeleting(transaction.id);
    try {
      await onDelete(transaction);
    } finally {
      setDeleting(null);
    }
  };

  const saveManual = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = Math.round(Number(draft.amount));
    if (!draft.description.trim() || !Number.isFinite(amount) || amount <= 0) return;
    setSaving(true);
    try {
      await onCreate({
        description: draft.description.trim(),
        amount,
        type: draft.type,
        category: draft.category,
        payment: draft.payment as CreateTransactionInput['payment'],
        occurredAt: draft.occurredAt,
        note: null,
      });
      setDraft((current) => ({ ...current, description: '', amount: '', occurredAt: todayKey() }));
      setManualOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="finz-page">
      <PageHeading
        kicker="Riwayat"
        title="Transaksi"
        subtitle="Catat sendiri lewat formulir singkat, atau biarkan Finz merapikannya lewat chat."
        action={
          <div className="finz-heading-actions">
            <button type="button" className="finz-btn ghost" onClick={() => setManualOpen((value) => !value)}>
              <Icon name="plus" size={18} /> Tambah manual
            </button>
            <button type="button" className="finz-btn" onClick={() => onNavigate('chat')}>
              <Icon name="chat" size={18} /> Catat via chat
            </button>
          </div>
        }
      />

      {manualOpen && (
        <section className="finz-widget finz-manual-card">
          <div className="finz-widget-head">
            <strong>Tambah transaksi manual</strong>
            <button type="button" className="finz-link" onClick={() => setManualOpen(false)}>
              Tutup
            </button>
          </div>
          <form className="finz-manual-form" onSubmit={(event) => void saveManual(event)}>
            <label className="finz-manual-wide">
              <span>Keterangan</span>
              <input value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} placeholder="Contoh: Makan siang" autoFocus />
            </label>
            <label>
              <span>Nominal</span>
              <input inputMode="numeric" value={draft.amount} onChange={(event) => setDraft((current) => ({ ...current, amount: event.target.value.replace(/[^0-9]/g, '') }))} placeholder="0" />
            </label>
            <label>
              <span>Tipe</span>
              <select value={draft.type} onChange={(event) => setDraft((current) => ({ ...current, type: event.target.value as TransactionType, category: event.target.value === 'income' ? 'Gaji' : 'Makan & Minum' }))}>
                <option value="expense">Pengeluaran</option>
                <option value="income">Pemasukan</option>
              </select>
            </label>
            <label>
              <span>Kategori</span>
              <select value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value as TransactionCategory }))}>
                {TRANSACTION_CATEGORIES.filter((category) => draft.type === 'income' ? category === 'Gaji' || category === 'Penghasilan lain' : category !== 'Gaji' && category !== 'Penghasilan lain').map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label>
              <span>Metode</span>
              <select value={draft.payment} onChange={(event) => setDraft((current) => ({ ...current, payment: event.target.value }))}>
                {PAYMENT_METHODS.map((payment) => <option key={payment} value={payment}>{payment}</option>)}
              </select>
            </label>
            <label>
              <span>Tanggal</span>
              <input type="date" value={draft.occurredAt} onChange={(event) => setDraft((current) => ({ ...current, occurredAt: event.target.value }))} />
            </label>
            <div className="finz-manual-submit">
              <button type="submit" className="finz-btn" disabled={saving || !draft.description.trim() || !draft.amount}>
                {saving ? 'Menyimpan…' : 'Simpan transaksi'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="finz-filter-bar">
        <label className="finz-search">
          <Icon name="list" size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari keterangan, kategori, metode…" aria-label="Cari transaksi" />
        </label>
        <select value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Filter bulan">
          <option value="all">Semua bulan</option>
          {months.map((key) => (
            <option key={key} value={key}>
              {monthName(key)}
            </option>
          ))}
        </select>
        <select value={type} onChange={(event) => setType(event.target.value as TypeFilter)} aria-label="Filter tipe">
          <option value="all">Semua tipe</option>
          <option value="income">Pemasukan</option>
          <option value="expense">Pengeluaran</option>
        </select>
      </div>

      <section className="finz-table-summary">
        <div>
          <small>Pemasukan</small>
          <b data-tone="green">{formatRupiah(income)}</b>
        </div>
        <div>
          <small>Pengeluaran</small>
          <b data-tone="red">{formatRupiah(expense)}</b>
        </div>
        <div>
          <small>Selisih</small>
          <b data-tone={income - expense >= 0 ? 'green' : 'red'}>{formatRupiah(income - expense)}</b>
        </div>
        <div>
          <small>Jumlah</small>
          <b>{rows.length} transaksi</b>
        </div>
      </section>

      <section className="finz-widget">
        {rows.length ? (
          <div className="finz-table-wrap">
            <table className="finz-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Keterangan</th>
                  <th>Kategori</th>
                  <th>Metode</th>
                  <th>Tipe</th>
                  <th>Nominal</th>
                  <th aria-label="Aksi" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDate(row.occurredAt, true)}</td>
                    <td>
                      <strong>{row.description}</strong>
                      {row.note ? <small className="finz-row-note">{row.note}</small> : null}
                    </td>
                    <td>{row.category}</td>
                    <td>{row.payment}</td>
                    <td>
                      <span className="finz-pill" data-type={row.type}>
                        {row.type === 'income' ? 'Masuk' : 'Keluar'}
                      </span>
                    </td>
                    <td className="finz-amount" data-type={row.type}>
                      {row.type === 'income' ? '+' : '−'}
                      {formatRupiah(row.amount)}
                    </td>
                    <td className="finz-table-action">
                      <button type="button" aria-label={`Hapus ${row.description}`} onClick={() => void remove(row)} disabled={deleting === row.id}>
                        <Icon name="trash" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="list" title="Tidak ada transaksi" body="Ubah filter, atau catat transaksi baru lewat chat Finz." />
        )}
      </section>
    </div>
  );
}
