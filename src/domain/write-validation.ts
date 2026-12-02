import type { Category, TransactionKind, Wallet } from '../data/repository';

export interface WalletDraft {
  name: string;
  openingBalance: number;
}

export function validateWalletInput(input: WalletDraft): string | null {
  const name = input.name.trim();
  if (!name) return 'Nama dompet wajib diisi.';
  if (name.length > 80) return 'Nama dompet maksimal 80 karakter.';
  if (!Number.isSafeInteger(input.openingBalance) || input.openingBalance < 0) {
    return 'Saldo awal harus bilangan bulat nol atau lebih.';
  }
  return null;
}

export interface TransactionDraft {
  type: TransactionKind;
  amount: number;
  walletId: string;
  toWalletId: string;
  categoryId: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
}

export function validateTransactionInput(input: TransactionDraft): string | null {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    return 'Nominal harus lebih dari nol.';
  }
  if (!input.walletId) return 'Pilih dompet dulu.';
  if (!input.wallets.some((wallet) => wallet.id === input.walletId)) return 'Dompet tidak ditemukan.';

  if (input.type === 'transfer') {
    if (!input.toWalletId) return 'Pilih dompet tujuan.';
    if (input.toWalletId === input.walletId) return 'Dompet asal dan tujuan harus berbeda.';
    if (!input.wallets.some((wallet) => wallet.id === input.toWalletId)) return 'Dompet tujuan tidak ditemukan.';
    return null;
  }

  if (!input.categoryId) return 'Pilih kategori dulu.';
  if (!input.categories.some((category) => category.id === input.categoryId && category.type === input.type)) {
    return 'Kategori tidak sesuai jenis transaksi.';
  }
  return null;
}
