import type { Category, Transaction, Wallet } from '../data/repository';
import { formatDateShort, formatMoney } from '../design/format';
import { Icon } from './Icon';

export function TransactionRow({
  transaction,
  category,
  wallet,
}: {
  transaction: Transaction;
  category?: Category;
  wallet?: Wallet;
}) {
  const sign = transaction.type === 'income' ? '+' : transaction.type === 'expense' ? '−' : '';
  const icon = transaction.type === 'income' ? 'arrow-down' : transaction.type === 'expense' ? 'arrow-up' : 'transfer';

  return (
    <article className="fz-tx-row">
      <span className={`fz-tx-icon fz-tx-icon-${transaction.type}`}>
        <Icon name={icon} size={18} />
      </span>
      <div className="fz-tx-copy">
        <strong>{transaction.title}</strong>
        <span>{category?.name ?? 'Tanpa kategori'} · {wallet?.name ?? 'Dompet'} · {formatDateShort(transaction.date)}</span>
      </div>
      <span className={`fz-tx-amount fz-tx-amount-${transaction.type}`}>
        {sign}{formatMoney(transaction.amount)}
      </span>
    </article>
  );
}
