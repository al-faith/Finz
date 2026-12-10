import { useState } from 'react';
import type { Budget, Category } from '../data/repository';
import { formatMoney } from '../design/format';
import { AmountKeypad } from './AmountKeypad';
import { Icon } from './Icon';
import { Row, Stack } from './layout';
import { Sheet } from './Sheet';
import { Progress } from './ui';

export function BudgetManagerSheet({
  budgets,
  categories,
  readOnly,
  onClose,
  onSaveBudget,
  onDeleteBudget,
}: {
  budgets: readonly Budget[];
  categories: readonly Category[];
  readOnly: boolean;
  onClose: () => void;
  onSaveBudget?: (categoryId: string, monthlyLimit: number) => Promise<void>;
  onDeleteBudget?: (id: string) => Promise<void>;
}) {
  const expenseCategories = categories.filter((item) => item.type === 'expense');
  const [selectedCategoryId, setSelectedCategoryId] = useState(expenseCategories[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function save() {
    if (readOnly || !onSaveBudget) {
      setNotice('Mode demo: data tidak disimpan.');
      return;
    }
    const limit = Number(amount || '0');
    if (!selectedCategoryId) {
      setNotice('Pilih kategori pengeluaran dulu.');
      return;
    }
    if (!Number.isSafeInteger(limit) || limit < 1) {
      setNotice('Isi nominal batas bulanan lebih dari nol.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await onSaveBudget(selectedCategoryId, limit);
      setAmount('');
    } catch {
      setNotice('Anggaran belum bisa disimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (readOnly || !onDeleteBudget) {
      setNotice('Mode demo: data tidak disimpan.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await onDeleteBudget(id);
    } catch {
      setNotice('Anggaran belum bisa dihapus. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose} labelledBy="fz-budget-manager-title">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">Keuangan</p>
              <h2 className="fz-display" id="fz-budget-manager-title">Anggaran bulanan</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body" gap={4}>
            {budgets.length > 0 && (
              <Stack gap={2}>
                <p className="fz-eyebrow">Anggaran aktif</p>
                {budgets.map((budget) => {
                  const percent = budget.limit > 0 ? Math.min(100, Math.round((budget.spent / budget.limit) * 100)) : 0;
                  return (
                    <Stack key={budget.id} className="fz-wallet-manager-item" gap={2}>
                      <Row justify="space-between" align="center" gap={3}>
                        <Stack className="fz-wallet-manager-copy" gap={1}>
                          <strong>{budget.name}</strong>
                          <small>{formatMoney(budget.spent)} dari {formatMoney(budget.limit)} ({percent}%)</small>
                        </Stack>
                        <button
                          className="fz-icon-button fz-icon-button-danger"
                          type="button"
                          disabled={busy}
                          aria-label={`Hapus anggaran ${budget.name}`}
                          onClick={() => void remove(budget.id)}
                        >
                          <Icon name="trash" size={18} />
                        </button>
                      </Row>
                      <Progress value={percent} label={`${budget.name} ${percent}%`} />
                    </Stack>
                  );
                })}
              </Stack>
            )}

            <Stack gap={3}>
              <p className="fz-eyebrow">Tambah atau ubah batas</p>
              <Row className="fz-chip-row" gap={2}>
                {expenseCategories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    className="fz-chip"
                    aria-pressed={selectedCategoryId === category.id}
                    onClick={() => {
                      setSelectedCategoryId(category.id);
                      setNotice('');
                    }}
                  >
                    {category.name}
                  </button>
                ))}
              </Row>
              <AmountKeypad
                value={amount}
                onChange={(next) => {
                  setAmount(next);
                  setNotice('');
                }}
                label="Batas per bulan"
              />
            </Stack>

            {notice && <p className="fz-form-notice">{notice}</p>}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            <button className="fz-primary-button" type="button" disabled={busy} onClick={() => void save()}>
              {busy ? 'Menyimpan...' : 'Simpan anggaran'}
            </button>
            {readOnly && <p className="fz-form-note">Mode demo: data tidak disimpan.</p>}
          </Stack>
        </>
      )}
    </Sheet>
  );
}
