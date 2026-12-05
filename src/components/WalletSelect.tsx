import { useState } from 'react';
import type { Wallet } from '../data/repository';
import { formatMoney } from '../design/format';
import { Icon } from './Icon';
import { Row, Stack } from './layout';

export function WalletSelect({
  label,
  value,
  wallets,
  excludeId,
  onChange,
  onAddWallet,
}: {
  label: string;
  value: string;
  wallets: Wallet[];
  excludeId?: string;
  onChange: (walletId: string) => void;
  onAddWallet: () => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = wallets.find((wallet) => wallet.id === value);
  const choices = wallets.filter((wallet) => wallet.id !== excludeId);

  function addWallet() {
    setOpen(false);
    onAddWallet();
  }

  return (
    <Stack className="fz-field" gap={1}>
      <span>{label}</span>
      <button
        className="fz-select-control"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span>{selected?.name ?? 'Pilih dompet'}</span>
        <Icon name="chevron-right" size={16} />
      </button>

      {open && (
        <div className="fz-select-layer" role="presentation">
          <button className="fz-sheet-backdrop" type="button" aria-label="Tutup pilihan dompet" onClick={() => setOpen(false)} />
          <Stack className="fz-sheet fz-select-sheet" gap={3} role="dialog" aria-modal="true" aria-label={label}>
            <div className="fz-sheet-handle" aria-hidden="true" />
            <Row className="fz-select-head" justify="space-between" align="flex-start" gap={3}>
              <Stack gap={1}>
                <p className="fz-eyebrow">Pilih dompet</p>
                <h2 className="fz-display">{label}</h2>
              </Stack>
              <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => setOpen(false)}>
                <Icon name="close" size={20} />
              </button>
            </Row>

            <Stack className="fz-select-list">
              {choices.map((wallet) => (
                <button
                  key={wallet.id}
                  className="fz-select-option"
                  type="button"
                  aria-pressed={wallet.id === value}
                  onClick={() => {
                    onChange(wallet.id);
                    setOpen(false);
                  }}
                >
                  <span className="fz-select-option-copy">
                    <strong>{wallet.name}</strong>
                    <small>{wallet.kind} · {formatMoney(wallet.balance)}</small>
                  </span>
                  {wallet.id === value && <Icon name="check" size={18} />}
                </button>
              ))}
            </Stack>

            <button className="fz-secondary-button fz-select-add" type="button" onClick={addWallet}>
              <Icon name="plus" size={18} /> Tambah dompet
            </button>
          </Stack>
        </div>
      )}
    </Stack>
  );
}
