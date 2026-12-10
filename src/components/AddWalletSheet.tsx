import { useState, type CSSProperties } from 'react';
import type { CreateWalletInput, Wallet } from '../data/repository';
import { validateWalletInput } from '../domain/write-validation';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Row, Stack } from './layout';

const WALLET_TYPES: Wallet['kind'][] = ['Tunai', 'Bank', 'E-wallet'];
const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'];

function formatDigits(digits: string): string {
  return new Intl.NumberFormat('id-ID').format(Number(digits || '0'));
}

export function AddWalletSheet({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (input: CreateWalletInput) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<Wallet['kind']>('Tunai');
  const [openingBalance, setOpeningBalance] = useState('');
  const [notice, setNotice] = useState('');

  function pressKey(key: string) {
    setNotice('');
    if (key === 'backspace') {
      setOpeningBalance((current) => current.slice(0, -1));
      return;
    }
    if (key === '000') {
      setOpeningBalance((current) => current === '' ? '0' : `${current}000`);
      return;
    }
    setOpeningBalance((current) => current === '0' ? key : `${current}${key}`);
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-wallet-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Dompet baru</p>
              <h2 className="fz-display" id="fz-wallet-title">Tambah dompet</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack
            as="form"
            className="fz-sheet-body fz-form"
            id="fz-wallet-form"
            onSubmit={(event) => {
              event.preventDefault();
              const input = {
                name: name.trim(),
                type,
                openingBalance: Number(openingBalance || '0'),
              };
              const error = validateWalletInput(input);
              if (error) {
                setNotice(error);
                return;
              }
              close(() => onSave(input));
            }}
          >
            <label className="fz-field">
              <span>Nama dompet</span>
              <input
                value={name}
                maxLength={80}
                onChange={(event) => {
                  setName(event.target.value);
                  setNotice('');
                }}
                placeholder="Misalnya Dompet harian"
                aria-label="Nama dompet"
                autoFocus
              />
            </label>

            <div className="fz-field">
              <span>Jenis</span>
              <div
                className="fz-segmented has-slider"
                role="group"
                aria-label="Jenis dompet"
                style={{
                  '--seg-count': WALLET_TYPES.length,
                  '--seg-index': Math.max(0, WALLET_TYPES.indexOf(type)),
                } as CSSProperties}
              >
                <span className="fz-segmented-slider" aria-hidden="true" />
                {WALLET_TYPES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={type === item}
                    onClick={() => setType(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="fz-amount-field">
              <span>Saldo awal (opsional)</span>
              <p><small>Rp</small> {formatDigits(openingBalance)}<span className="fz-caret" /></p>
            </div>

            <div className="fz-keypad" aria-label="Keypad saldo awal">
              {KEYPAD.map((key) => (
                <button className="fz-key" type="button" key={key} onClick={() => pressKey(key)}>{key}</button>
              ))}
              <button className="fz-key fz-key-muted" type="button" aria-label="Hapus angka" onClick={() => pressKey('backspace')}>
                <Icon name="backspace" size={20} />
              </button>
            </div>

            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="submit" form="fz-wallet-form">Simpan dompet</button>
            <p className="fz-form-note">Saldo awal bisa diubah lewat transaksi nanti.</p>
          </Stack>
        </>
      )}
    </Sheet>
  );
}
