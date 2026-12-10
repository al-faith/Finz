import { useState, type CSSProperties } from 'react';
import type { Category, CategoryKind } from '../data/repository';
import { Icon } from './Icon';
import { Row, Stack } from './layout';
import { Sheet } from './Sheet';

export function CategoryManagerSheet({
  categories,
  readOnly,
  onClose,
  onCreateCategory,
  onDeleteCategory,
}: {
  categories: readonly Category[];
  readOnly: boolean;
  onClose: () => void;
  onCreateCategory?: (input: { name: string; type: CategoryKind }) => Promise<void>;
  onDeleteCategory?: (id: string) => Promise<void>;
}) {
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const filtered = categories.filter((item) => item.type === kind);

  async function addCategory() {
    if (readOnly || !onCreateCategory) {
      setNotice('Mode demo: data tidak disimpan.');
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      setNotice('Nama kategori wajib diisi.');
      return;
    }
    if (filtered.some((item) => item.name.toLowerCase() === trimmed.toLowerCase())) {
      setNotice('Kategori dengan nama itu sudah ada.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await onCreateCategory({ name: trimmed, type: kind });
      setName('');
    } catch {
      setNotice('Kategori belum bisa ditambahkan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  async function removeCategory(id: string) {
    if (readOnly || !onDeleteCategory) {
      setNotice('Mode demo: data tidak disimpan.');
      return;
    }
    if (filtered.length <= 1) {
      setNotice('Minimal harus tersisa satu kategori untuk jenis ini.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await onDeleteCategory(id);
    } catch {
      setNotice('Kategori belum bisa dihapus. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-category-manager-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Keuangan</p>
              <h2 className="fz-display" id="fz-category-manager-title">Kategori transaksi</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body" gap={3}>
            <div
              className="fz-segmented fz-theme-segmented has-slider"
              role="group"
              aria-label="Jenis kategori"
              style={{
                '--seg-count': 2,
                '--seg-index': kind === 'expense' ? 0 : 1,
              } as CSSProperties}
            >
              <span className="fz-segmented-slider" aria-hidden="true" />
              <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>
                Pengeluaran
              </button>
              <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>
                Pemasukan
              </button>
            </div>

            <Stack className="fz-wallet-manager-list" gap={2}>
              {filtered.map((category) => (
                <Row key={category.id} className="fz-wallet-manager-item" justify="space-between" align="center" gap={3}>
                  <strong className="fz-category-item-name">{category.name}</strong>
                  <button
                    className="fz-icon-button fz-icon-button-danger"
                    type="button"
                    disabled={busy || filtered.length <= 1}
                    aria-label={`Hapus kategori ${category.name}`}
                    onClick={() => void removeCategory(category.id)}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </Row>
              ))}
            </Stack>

            <label className="fz-field">
              <span>Kategori baru ({kind === 'expense' ? 'Pengeluaran' : 'Pemasukan'})</span>
              <input
                value={name}
                maxLength={80}
                placeholder="Misalnya Kopi, Skincare, Freelance"
                onChange={(event) => {
                  setName(event.target.value);
                  setNotice('');
                }}
              />
            </label>

            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="button" disabled={busy} onClick={() => void addCategory()}>
              <Icon name="plus" size={18} /> {busy ? 'Menambahkan...' : 'Tambah kategori'}
            </button>
            {readOnly && <p className="fz-form-note">Mode demo: data tidak disimpan.</p>}
          </Stack>
        </>
      )}
    </Sheet>
  );
}
