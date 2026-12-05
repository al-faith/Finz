import type { Category, Transaction, Wallet } from '../data/repository';
import { formatDateShort, formatMoney } from '../design/format';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Row, Stack } from './layout';

export function TransactionDetailSheet({
  transaction,
  category,
  wallet,
  canDelete,
  onClose,
  onDelete,
}: {
  transaction: Transaction;
  category?: Category;
  wallet?: Wallet;
  canDelete: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  const neutral = Boolean(transaction.isOpeningBalance);
  const typeLabel = neutral
    ? 'Saldo awal'
    : transaction.type === 'income'
      ? 'Pemasukan'
      : transaction.type === 'expense'
        ? 'Pengeluaran'
        : 'Transfer';

  return (
    <Sheet onClose={onClose} labelledBy="fz-detail-title" panelClassName="fz-detail-sheet">
      {(close) => (
        <>
          <div className="fz-sheet-handle" aria-hidden="true" />
          <Row as="header" className="fz-sheet-head" align="flex-start" justify="space-between" gap={3}>
            <Stack gap={1}>
              <p className="fz-eyebrow">{typeLabel}</p>
              <h2 className="fz-display" id="fz-detail-title">{transaction.title}</h2>
            </Stack>
            <button className="fz-icon-button" type="button" aria-label="Tutup" onClick={() => close()}>
              <Icon name="close" size={20} />
            </button>
          </Row>

          <Stack className="fz-sheet-body" gap={2}>
            <p className={`fz-detail-amount${neutral ? ' fz-detail-amount-neutral' : ` fz-tx-amount-${transaction.type}`}`}>
              {neutral ? '' : transaction.type === 'income' ? '+' : transaction.type === 'expense' ? '-' : ''}
              {formatMoney(transaction.amount)}
            </p>
            <dl className="fz-detail-list">
              <div><dt>Dompet</dt><dd>{wallet?.name ?? 'Dompet'}</dd></div>
              <div><dt>Kategori</dt><dd>{neutral ? 'Saldo awal' : category?.name ?? 'Tanpa kategori'}</dd></div>
              <div><dt>Tanggal</dt><dd>{formatDateShort(transaction.date)}</dd></div>
            </dl>
            {neutral && (
              <p className="fz-form-note">Saldo awal dompet tidak bisa dihapus dari riwayat.</p>
            )}
          </Stack>

          <Stack as="footer" className="fz-sheet-footer">
            {canDelete && (
              <button className="fz-danger-button" type="button" onClick={() => close(onDelete)}>
                <Icon name="trash" size={17} /> Hapus transaksi
              </button>
            )}
            <button className="fz-text-button" type="button" onClick={() => close()}>Tutup</button>
          </Stack>
        </>
      )}
    </Sheet>
  );
}
