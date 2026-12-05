import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AMOUNT_FONT_BASE_REM,
  AMOUNT_FONT_MIN_REM,
  amountFontClass,
  amountFontStep,
  amountTextWidthPx,
  formatMoney,
} from '../src/design/format.ts';

test('amountFontStep memakai ukuran dasar sampai 11 karakter', () => {
  assert.equal(amountFontStep('12345'), AMOUNT_FONT_BASE_REM);
  assert.equal(amountFontStep('12345678901'), AMOUNT_FONT_BASE_REM);
});

test('amountFontStep menurunkan satu tingkat untuk 12 sampai 15 karakter', () => {
  assert.equal(amountFontStep('123456789012'), 0.8125);
  assert.equal(amountFontStep('123456789012345'), 0.8125);
});

test('amountFontStep menurunkan dua tingkat dan berhenti di minimum', () => {
  assert.equal(amountFontStep('1234567890123456'), AMOUNT_FONT_MIN_REM);
  assert.equal(amountFontStep('123456789012345678901'), AMOUNT_FONT_MIN_REM);
});

test('amountFontClass memilih kelas ukuran sesuai panjang teks', () => {
  assert.equal(amountFontClass('12345'), 'fz-amount-value');
  assert.equal(amountFontClass('123456789012'), 'fz-amount-value fz-amount-value-mid');
  assert.equal(amountFontClass('1234567890123456'), 'fz-amount-value fz-amount-value-small');
});

test('angka Rp 9.000.200.020.000 tetap muat di kartu pada lebar 360px', () => {
  const teks = formatMoney(9_000_200_020_000);
  const lebarKartu = 360 - 16 * 2 - 16 * 2;
  assert.ok(amountTextWidthPx(teks) <= lebarKartu, `${amountTextWidthPx(teks)} > ${lebarKartu}`);
});
