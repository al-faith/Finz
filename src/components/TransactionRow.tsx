import type { Category, Transaction, Wallet } from '../data/repository';
import { formatDateShort, formatMoney } from '../design/format';
import { Icon } from './Icon';

export function TransactionRow({
  transaction,
  category,
  wallet,
  onSelect,
}: {
  transaction: Transaction;
  category?: Category;
  wallet?: Wallet;
  onSelect?: () => void;
}) {
  const neutral = Boolean(transaction.isOpeningBalance);
  const sign = neutral ? '' : transaction.type === 'income' ? '+' : transaction.type === 'expense' ? '-' : '';
  const icon = neutral
    ? 'wallet'
    : transaction.type === 'income'
      ? 'arrow-down'
      : transaction.type === 'expense'
        ? 'arrow-up'
        : 'transfer';
  const tone = neutral ? 'opening' : transaction.type;

  const content = (
    <>
      <span className={`fz-tx-icon fz-tx-icon-${tone}`}>
        <Icon name={icon} size={18} />
      </span>
      <div className="fz-tx-copy">
        <strong>{transaction.title}</strong>
        <span>
          {neutral ? 'Saldo awal' : category?.name ?? 'Tanpa kategori'} · {wallet?.name ?? 'Dompet'} · {formatDateShort(transaction.date)}
        </span>
      </div>
      <span className={`fz-tx-amount fz-tx-amount-${tone}`}>
        {sign}{formatMoney(transaction.amount)}
      </span>
    </>
  );

  if (onSelect) {
    return (
      <button className="fz-tx-row fz-tx-row-button" type="button" onClick={onSelect}>
        {content}
      </button>
    );
  }

  return <article className="fz-tx-row">{content}</article>;
}
