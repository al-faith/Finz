import { useState } from 'react';
import type { Category, CreateTransactionInput, TransactionKind, Wallet } from '../data/repository';
import { formatDateShort } from '../design/format';
import { validateTransactionInput } from '../domain/write-validation';
import { Icon } from './Icon';
import { Grid, Row, Stack } from './layout';

const TYPE_OPTIONS: Array<{ id: TransactionKind; label: string }> = [
  { id: 'expense', label: 'Pengeluaran' },
  { id: 'income', label: 'Pemasukan' },
  { id: 'transfer', label: 'Transfer' },
];

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'];

function formatDigits(digits: string): string {
  return new Intl.NumberFormat('id-ID').format(Number(digits || '0'));
}

export function CatatSheet({
  categories,
  wallets,
  today,
  onClose,
  onOpenSen,
  onAddWallet,
  onSave,
}: {
  categories: Category[];
  wallets: Wallet[];
  today: string;
  onClose: () => void;
  onOpenSen: () => void;
  onAddWallet: () => void;
  onSave?: (input: CreateTransactionInput) => void;
}) {
  const [type, setType] = useState<TransactionKind>('expense');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState(categories.find((item) => item.type === 'expense')?.id ?? '');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [fromWalletId, setFromWalletId] = useState(wallets[0]?.id ?? '');
  const [toWalletId, setToWalletId] = useState(wallets[1]?.id ?? wallets[0]?.id ?? '');
  const [date, setDate] = useState(today);
  const [notice, setNotice] = useState('');
  const visibleCategories = type === 'transfer' ? [] : categories.filter((item) => item.type === type);
  const targetWallets = wallets.filter((item) => item.id !== fromWalletId);

  if (wallets.length === 0) {
    return (
      <div className="fz-sheet-layer" role="presentation">
        <button className="fz-sheet-backdrop" type="button" aria-label="Tutup form" onClick={onClose} />
        <Stack as="section" className="fz-sheet" role="dialog" aria-modal="true" aria-labelledby="fz-catat-title">
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Catat manual</p>
              <h2 className="fz-display" id="fz-catat-title">Catat transaksi</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={onClose}>
              <Icon name="close" size={20} />
            </button>
          </Row>
          <Stack className="fz-sheet-body fz-catat-empty" gap={2}>
            <span className="fz-note-icon"><Icon name="wallet" size={20} /></span>
            <strong>Belum ada dompet</strong>
            <p>Tambahkan dompet dulu supaya transaksi punya tempat saldo.</p>
          </Stack>
          <Stack as="footer" className="fz-sheet-footer">
            <button
              className="fz-primary-button"
              type="button"
              onClick={() => {
                onClose();
                onAddWallet();
              }}
            >
              Tambah dompet dulu
            </button>
          </Stack>
        </Stack>
      </div>
    );
  }

  function pressKey(key: string) {
    setNotice('');
    if (key === 'backspace') {
      setAmount((current) => current.slice(0, -1));
      return;
    }
    if (key === '000') {
      setAmount((current) => current === '' ? '0' : `${current}000`);
      return;
    }
    setAmount((current) => current === '0' ? key : `${current}${key}`);
  }

  return (
    <div className="fz-sheet-layer" role="presentation">
      <button className="fz-sheet-backdrop" type="button" aria-label="Tutup form" onClick={onClose} />
      <Stack as="section" className="fz-sheet" role="dialog" aria-modal="true" aria-labelledby="fz-catat-title">
        <div className="fz-sheet-handle" aria-hidden="true" />
        <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
          <Stack gap={1}>
            <p className="fz-eyebrow">Catat manual</p>
            <h2 className="fz-display" id="fz-catat-title">Catat transaksi</h2>
          </Stack>
          <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </Row>

        <Stack
          as="form"
          className="fz-sheet-body fz-form"
          id="fz-catat-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!onSave) {
              setNotice('Mode demo: transaksi belum tersimpan.');
              return;
            }
            const draft = {
              type,
              amount: Number(amount || '0'),
              walletId: type === 'transfer' ? fromWalletId : walletId,
              toWalletId: type === 'transfer' ? toWalletId : '',
              categoryId: type === 'transfer' ? '' : categoryId,
              wallets,
              categories,
            };
            const error = validateTransactionInput(draft);
            if (error) {
              setNotice(error);
              return;
            }
            const category = categories.find((item) => item.id === categoryId);
            onSave({
              type,
              amount: draft.amount,
              walletId: draft.walletId,
              toWalletId: type === 'transfer' ? toWalletId : undefined,
              categoryId: type === 'transfer' ? undefined : categoryId,
              description: note.trim() || (type === 'transfer' ? 'Transfer' : category?.name ?? 'Transaksi'),
              date: date || today,
            });
          }}
        >
          <Row className="fz-segmented" gap={1} role="group" aria-label="Jenis transaksi">
            {TYPE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={type === option.id}
                onClick={() => {
                  setType(option.id);
                  setCategoryId(option.id === 'transfer' ? '' : categories.find((item) => item.type === option.id)?.id ?? '');
                  setNotice('');
                }}
              >
                {option.label}
              </button>
            ))}
          </Row>

          <Row className="fz-amount-field" align="flex-end" justify="space-between" gap={3}>
            <span>Nominal</span>
            <p><small>Rp</small> {formatDigits(amount)}<span className="fz-caret" /></p>
          </Row>

          <Grid className="fz-keypad" gap={2} aria-label="Keypad nominal">
            {KEYPAD.map((key) => (
              <button className="fz-key" type="button" key={key} onClick={() => pressKey(key)}>{key}</button>
            ))}
            <button className="fz-key fz-key-muted" type="button" aria-label="Hapus angka" onClick={() => pressKey('backspace')}>
              <Icon name="backspace" size={20} />
            </button>
          </Grid>

          {type === 'transfer' ? (
            <div className="fz-form-row">
              <label className="fz-field">
                <span>Dari dompet</span>
                <select
                  value={fromWalletId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setFromWalletId(next);
                    if (toWalletId === next) {
                      setToWalletId(wallets.find((item) => item.id !== next)?.id ?? '');
                    }
                  }}
                >
                  {wallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>{wallet.name}</option>
                  ))}
                </select>
              </label>
              <label className="fz-field">
                <span>Ke dompet</span>
                <select value={toWalletId} onChange={(event) => setToWalletId(event.target.value)}>
                  {targetWallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>{wallet.name}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <>
              <div className="fz-field">
                <span>Kategori</span>
                <div className="fz-chip-row">
                  {visibleCategories.map((category) => (
                    <button
                      key={category.id}
                      className="fz-chip"
                      type="button"
                      aria-pressed={categoryId === category.id}
                      onClick={() => setCategoryId(category.id)}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>
              </div>
              <label className="fz-field">
                <span>Dompet</span>
                <select value={walletId} onChange={(event) => setWalletId(event.target.value)}>
                  {wallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>{wallet.name}</option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label className="fz-date-control">
            <span><Icon name="calendar" size={18} /> Tanggal</span>
            <strong>{date === today ? 'Hari ini' : formatDateShort(date)} <Icon name="chevron-right" size={16} /></strong>
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Pilih tanggal" />
          </label>

          <label className="fz-field">
            <span>Catatan</span>
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Misalnya makan siang" aria-label="Catatan transaksi" />
          </label>

          {notice && <p className="fz-form-notice">{notice}</p>}
        </Stack>

        <Stack as="footer" className="fz-sheet-footer">
          <button className="fz-primary-button" type="submit" form="fz-catat-form">Simpan transaksi</button>
          <button className="fz-sen-shortcut" type="button" onClick={onOpenSen}>
            <Icon name="chat" size={16} /> Catat pakai Sen
          </button>
          {!onSave && <p className="fz-form-note">Mode demo: transaksi belum tersimpan.</p>}
        </Stack>
      </Stack>
    </div>
  );
}
