import { useState } from 'react';
import type { Wallet } from '../data/repository';
import { formatMoney } from '../design/format';
import { Icon } from './Icon';
import { Row, Stack } from './layout';
import { Sheet } from './Sheet';

export function WalletManagerSheet({
  wallets,
  readOnly,
  onClose,
  onAddWallet,
  onRenameWallet,
  onDeleteWallet,
}: {
  wallets: readonly Wallet[];
  readOnly: boolean;
  onClose: () => void;
  onAddWallet: () => void;
  onRenameWallet?: (id: string, name: string) => Promise<void>;
  onDeleteWallet?: (id: string) => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  function startEdit(wallet: Wallet) {
    setConfirmDeleteId(null);
    setNotice('');
    setEditingId(wallet.id);
    setDraftName(wallet.name);
  }

  async function saveRename(id: string) {
    const trimmed = draftName.trim();
    if (!trimmed) {
      setNotice('Nama dompet wajib diisi.');
      return;
    }
    if (readOnly || !onRenameWallet) {
      setNotice('Mode demo: data tidak disimpan.');
      return;
    }
    setBusyId(id);
    setNotice('');
    try {
      await onRenameWallet(id, trimmed);
      setEditingId(null);
    } catch {
      setNotice('Nama dompet belum bisa diubah. Coba lagi.');
    } finally {
      setBusyId(null);
    }
  }

  async function runDelete(id: string) {
    if (readOnly || !onDeleteWallet) {
      setNotice('Mode demo: data tidak disimpan.');
      return;
    }
    setBusyId(id);
    setNotice('');
    try {
      await onDeleteWallet(id);
      setConfirmDeleteId(null);
    } catch {
      setNotice('Dompet belum bisa dihapus. Coba lagi.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-wallet-manager-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Dompet</p>
              <h2 className="fz-display" id="fz-wallet-manager-title">Kelola dompet</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body" gap={3}>
            {wallets.length === 0 ? (
              <p className="fz-empty-copy">Belum ada dompet. Tambahkan dompet pertamamu di bawah.</p>
            ) : (
              <Stack className="fz-wallet-manager-list" gap={2}>
                {wallets.map((wallet) => {
                  const isEditing = editingId === wallet.id;
                  const isConfirming = confirmDeleteId === wallet.id;
                  const busy = busyId === wallet.id;

                  return (
                    <Stack key={wallet.id} className="fz-wallet-manager-item" gap={2}>
                      {isEditing ? (
                        <Stack gap={2}>
                          <label className="fz-field">
                            <span>Nama dompet ({wallet.kind})</span>
                            <input
                              value={draftName}
                              maxLength={80}
                              autoFocus
                              onChange={(event) => {
                                setDraftName(event.target.value);
                                setNotice('');
                              }}
                              aria-label="Ubah nama dompet"
                            />
                          </label>
                          <Row gap={2}>
                            <button
                              className="fz-primary-button fz-grow"
                              type="button"
                              disabled={busy}
                              onClick={() => void saveRename(wallet.id)}
                            >
                              {busy ? 'Menyimpan...' : 'Simpan'}
                            </button>
                            <button
                              className="fz-secondary-button fz-grow"
                              type="button"
                              disabled={busy}
                              onClick={() => setEditingId(null)}
                            >
                              Batal
                            </button>
                          </Row>
                        </Stack>
                      ) : (
                        <>
                          <Row justify="space-between" align="center" gap={3}>
                            <Stack className="fz-wallet-manager-copy" gap={1}>
                              <strong>{wallet.name}</strong>
                              <small>{wallet.kind} · {formatMoney(wallet.balance)}</small>
                            </Stack>
                            <Row gap={1}>
                              <button
                                className="fz-icon-button"
                                type="button"
                                aria-label={`Ubah ${wallet.name}`}
                                onClick={() => startEdit(wallet)}
                              >
                                <Icon name="edit" size={18} />
                              </button>
                              <button
                                className="fz-icon-button fz-icon-button-danger"
                                type="button"
                                aria-label={`Hapus ${wallet.name}`}
                                onClick={() => {
                                  setEditingId(null);
                                  setNotice('');
                                  setConfirmDeleteId(isConfirming ? null : wallet.id);
                                }}
                              >
                                <Icon name="trash" size={18} />
                              </button>
                            </Row>
                          </Row>

                          {isConfirming && (
                            <Stack className="fz-wallet-delete-confirm" gap={2}>
                              <p className="fz-form-warning">
                                Hapus dompet "{wallet.name}"? Dompet akan disembunyikan dari daftar aktif; riwayat
                                transaksi lama tetap tersimpan.
                              </p>
                              <Row gap={2}>
                                <button
                                  className="fz-danger-button fz-grow"
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void runDelete(wallet.id)}
                                >
                                  {busy ? 'Menghapus...' : 'Ya, hapus'}
                                </button>
                                <button
                                  className="fz-secondary-button fz-grow"
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Batal
                                </button>
                              </Row>
                            </Stack>
                          )}
                        </>
                      )}
                    </Stack>
                  );
                })}
              </Stack>
            )}

            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button
              className="fz-primary-button"
              type="button"
              onClick={() => close(() => onAddWallet())}
            >
              <Icon name="plus" size={18} /> Tambah dompet
            </button>
            {readOnly && <p className="fz-form-note">Mode demo: perubahan dompet tidak disimpan.</p>}
          </Stack>
        </>
      )}
    </Sheet>
  );
}
