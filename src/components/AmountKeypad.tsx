import { Icon } from './Icon';
import { Grid, Row } from './layout';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'];

export function formatDigits(digits: string): string {
  return new Intl.NumberFormat('id-ID').format(Number(digits || '0'));
}

export function AmountKeypad({
  value,
  onChange,
  label = 'Nominal',
  ariaLabel = 'Keypad nominal',
}: {
  value: string;
  onChange: (digits: string) => void;
  label?: string;
  ariaLabel?: string;
}) {
  function pressKey(key: string) {
    if (key === 'backspace') {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === '000') {
      onChange(value === '' ? '0' : `${value}000`);
      return;
    }
    onChange(value === '0' ? key : `${value}${key}`);
  }

  return (
    <>
      <Row className="fz-amount-field" align="flex-end" justify="space-between" gap={3}>
        <span>{label}</span>
        <p><small>Rp</small> {formatDigits(value)}<span className="fz-caret" /></p>
      </Row>

      <Grid className="fz-keypad" gap={2} aria-label={ariaLabel}>
        {KEYPAD.map((key) => (
          <button className="fz-key" type="button" key={key} onClick={() => pressKey(key)}>{key}</button>
        ))}
        <button className="fz-key fz-key-muted" type="button" aria-label="Hapus angka" onClick={() => pressKey('backspace')}>
          <Icon name="backspace" size={20} />
        </button>
      </Grid>
    </>
  );
}
