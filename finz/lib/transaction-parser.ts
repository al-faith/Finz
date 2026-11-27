import type { PaymentMethod, TransactionCategory, TransactionType } from "./db-schema.ts";

export interface ParsedTransaction {
  id: number;
  occurredAt: string;
  description: string;
  category: TransactionCategory;
  payment: PaymentMethod;
  type: TransactionType;
  amount: number;
  icon: string;
}

export interface ParseOptions {
  date?: string;
  startId?: number;
}

const AMOUNT_UNITS: Record<string, number> = {
  rb: 1000,
  ribu: 1000,
  k: 1000,
  jt: 1000000,
  juta: 1000000,
};

const AMOUNT_PATTERN = /(\d[\d.,]*)\s*(ribu|juta|rb|jt|k)?/;

const AMOUNT_TEXT_PATTERN = /(?:rp\.?\s*)?\d[\d.,]*\s*(?:ribu|juta|rb|jt|k)?/gi;

const FILLER_WORDS =
  /\b(tadi|barusan|kemarin|pagi|siang|sore|malam|hari ini|beli|bayar|dapet|dapat|pakai|pake|dengan|sebesar|untuk|di|ke|nya|terus|lalu|trus|dan)\b/gi;

const PAYMENT_WORDS = /\b(qris|cash|tunai|transfer|ovo|debit|gopay|dana|shopeepay)\b/gi;

interface CategoryRule {
  category: TransactionCategory;
  icon: string;
  test: RegExp;
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: "Makan & Minum",
    icon: "☕",
    test: /(kopi|makan|ayam|nasi|resto|jajan|minum|kafe|cafe|bakso|soto|mie|roti|buah|sayur|warung|gofood|grabfood)/,
  },
  {
    category: "Transportasi",
    icon: "◈",
    test: /(grab|gojek|ojek|bensin|parkir|transport|taksi|taxi|bus|kereta|tiket|tol|bengkel)/,
  },
  {
    category: "Tagihan",
    icon: "◌",
    test: /(tagihan|listrik|internet|wifi|paket data|pulsa|token|langganan|iuran|kos|sewa)/,
  },
  {
    category: "Hiburan",
    icon: "◉",
    test: /(film|nonton|bioskop|game|hiburan|konser|spotify|netflix|youtube)/,
  },
  {
    category: "Belanja",
    icon: "🛍",
    test: /(belanja|beli|market|shop|indomaret|alfamart|supermarket|minimarket|pakaian|baju|sepatu)/,
  },
  {
    category: "Penghasilan lain",
    icon: "✦",
    test: /(bonus|freelance|honor|cashback|untung|profit|pemasukan)/,
  },
  {
    category: "Gaji",
    icon: "✦",
    test: /(gaji|upah|thr)/,
  },
];

const INCOME_PATTERN =
  /(gaji|dapat|dapet|masuk|transferan|bonus|freelance|honor|dibayar|pemasukan|untung|profit|cashback)/;

const TRANSACTION_HINTS =
  /(beli|bayar|jajan|makan|minum|kopi|grab|gojek|ojek|bensin|parkir|gaji|dapat|dapet|transfer|bonus|freelance|honor|belanja|nonton|film|tagihan|listrik|internet|paket|langganan|sewa|iuran|cashback|pemasukan|pengeluaran)/;

const CURRENCY_HINT = /(rp|rb|ribu|juta|jt)|(\d\s*k\b)/;

export function parseAmount(input: string): number | null {
  const match = input.toLowerCase().match(AMOUNT_PATTERN);
  if (!match) return null;

  const raw = match[1];
  const unit = match[2] ?? "";
  const multiplier = unit ? AMOUNT_UNITS[unit] : 1;
  if (!multiplier) return null;

  const decimalSuffix = multiplier > 1 && /[.,]\d{1,2}$/.test(raw);
  const value = decimalSuffix ? Number(raw.replace(",", ".")) : Number(raw.replace(/[.,]/g, ""));

  if (!Number.isFinite(value) || value <= 0) return null;

  return Math.round(value * multiplier);
}

function detectCategory(chunk: string, income: boolean): { category: TransactionCategory; icon: string } {
  for (const rule of CATEGORY_RULES) {
    if (rule.test.test(chunk)) {
      if (!income && (rule.category === "Gaji" || rule.category === "Penghasilan lain")) {
        continue;
      }
      return { category: rule.category, icon: rule.icon };
    }
  }

  if (income) {
    return { category: "Penghasilan lain", icon: "✦" };
  }

  return { category: "Lainnya", icon: "●" };
}

function detectPayment(chunk: string): PaymentMethod {
  if (/qris/.test(chunk)) return "QRIS";
  if (/(cash|tunai)/.test(chunk)) return "Cash";
  if (/transfer/.test(chunk)) return "Transfer";
  if (/\bovo\b/.test(chunk)) return "OVO";
  if (/debit/.test(chunk)) return "Debit";
  return "Lainnya";
}

function buildDescription(chunk: string, income: boolean): string {
  const cleaned = chunk
    .replace(AMOUNT_TEXT_PATTERN, " ")
    .replace(PAYMENT_WORDS, " ")
    .replace(FILLER_WORDS, " ")
    .replace(/[.,;:!?]+$/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return income ? "Pemasukan" : "Pengeluaran";

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function parseTransactions(text: string, options: ParseOptions = {}): ParsedTransaction[] {
  const date = options.date ?? new Date().toISOString().slice(0, 10);
  const startId = options.startId ?? 1;
  const lower = text.toLowerCase();

  const chunks = lower
    .split(/(?:;|\s+dan\s+|\s+terus\s+|\s+lalu\s+|\s+trus\s+|,\s+)/i)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const found: ParsedTransaction[] = [];

  for (const chunk of chunks) {
    const amount = parseAmount(chunk);
    if (!amount) continue;

    const income = INCOME_PATTERN.test(chunk);
    const category = detectCategory(chunk, income);

    const looksLikeTransaction =
      TRANSACTION_HINTS.test(chunk) || CURRENCY_HINT.test(chunk) || category.category !== "Lainnya";
    if (!looksLikeTransaction) continue;

    found.push({
      id: startId + found.length,
      occurredAt: date,
      description: buildDescription(chunk, income),
      category: category.category,
      payment: detectPayment(chunk),
      type: income ? "income" : "expense",
      amount,
      icon: category.icon,
    });
  }

  return found;
}
