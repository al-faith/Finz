import { useEffect, useRef, useState } from 'react';
import type { Category, CreateTransactionInput, TransactionKind, Wallet } from '../data/repository';
import { validateTransactionInput } from '../domain/write-validation';
import { DatePicker } from './DatePicker';
import { Icon } from './Icon';
import { WalletSelect } from './WalletSelect';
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
  const [toWalletId, setToWalletId] = useState(wallets[1]?.id ?? '');
  const [date, setDate] = useState(today);
  const [notice, setNotice] = useState('');
  const knownWalletIds = useRef(wallets.map((wallet) => wallet.id));
  const pendingWallet = useRef<'wallet' | 'from' | 'to' | null>(null);
  const visibleCategories = type === 'transfer' ? [] : categories.filter((item) => item.type === type);

  useEffect(() => {
    const added = wallets.find((wallet) => !knownWalletIds.current.includes(wallet.id));
    knownWalletIds.current = wallets.map((wallet) => wallet.id);
    const target = pendingWallet.current;
    if (!added || !target) return;
    if (target === 'wallet') setWalletId(added.id);
    if (target === 'from') {
      setFromWalletId(added.id);
      setToWalletId((current) => current === added.id
        ? wallets.find((wallet) => wallet.id !== added.id)?.id ?? ''
        : current);
    }
    if (target === 'to') setToWalletId(added.id);
    pendingWallet.current = null;
  }, [wallets]);

  function openAddWallet(target: 'wallet' | 'from' | 'to') {
    pendingWallet.current = target;
    onAddWallet();
  }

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
            <Grid className="fz-form-row" gap={2}>
              <WalletSelect
                label="Dari dompet"
                value={fromWalletId}
                wallets={wallets}
                excludeId={toWalletId}
                onChange={(next) => {
                  setFromWalletId(next);
                  if (toWalletId === next) {
                    setToWalletId(wallets.find((item) => item.id !== next)?.id ?? '');
                  }
                }}
                onAddWallet={() => openAddWallet('from')}
              />
              <WalletSelect
                label="Ke dompet"
                value={toWalletId}
                wallets={wallets}
                excludeId={fromWalletId}
                onChange={setToWalletId}
                onAddWallet={() => openAddWallet('to')}
              />
            </Grid>
          ) : (
            <>
              <Stack className="fz-field" gap={1}>
                <span>Kategori</span>
                <Row className="fz-chip-row" gap={2}>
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
                </Row>
              </Stack>
              <WalletSelect
                label="Dompet"
                value={walletId}
                wallets={wallets}
                onChange={setWalletId}
                onAddWallet={() => openAddWallet('wallet')}
              />
            </>
          )}

          <DatePicker value={date} today={today} onChange={setDate} />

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
