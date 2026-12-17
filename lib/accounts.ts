export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export type AccountCode =
  | 'cash'
  | 'receivable'
  | 'inventory'
  | 'equipment'
  | 'vehicle'
  | 'accum_depr'
  | 'payables'
  | 'loan'
  | 'share_capital'
  | 'retained'
  | 'drawings'
  | 'opening_adjust'
  | 'sales'
  | 'service'
  | 'other_income'
  | 'finance_income'
  | 'cogs'
  | 'salary'
  | 'rent'
  | 'utilities'
  | 'marketing'
  | 'transport'
  | 'office'
  | 'professional'
  | 'insurance'
  | 'communication'
  | 'travel'
  | 'training'
  | 'tax_expense'
  | 'interest'
  | 'depreciation'
  | 'donation'
  | 'misc';

export interface AccountMeta {
  code: AccountCode;
  name: string;
  nameEn: string;
  type: AccountType;
  normal: 'debit' | 'credit';
  current?: boolean;
}

export const ACCOUNTS: Record<AccountCode, AccountMeta> = {
  cash: { code: 'cash', name: 'Kas & Bank', nameEn: 'Cash and bank', type: 'asset', normal: 'debit', current: true },
  receivable: { code: 'receivable', name: 'Piutang Usaha', nameEn: 'Trade receivables', type: 'asset', normal: 'debit', current: true },
  inventory: { code: 'inventory', name: 'Persediaan', nameEn: 'Inventories', type: 'asset', normal: 'debit', current: true },
  equipment: { code: 'equipment', name: 'Peralatan & Mesin', nameEn: 'Equipment', type: 'asset', normal: 'debit' },
  vehicle: { code: 'vehicle', name: 'Kendaraan', nameEn: 'Vehicles', type: 'asset', normal: 'debit' },
  accum_depr: { code: 'accum_depr', name: 'Akumulasi Penyusutan', nameEn: 'Accumulated depreciation', type: 'asset', normal: 'credit' },
  payables: { code: 'payables', name: 'Utang Usaha', nameEn: 'Trade payables', type: 'liability', normal: 'credit', current: true },
  loan: { code: 'loan', name: 'Utang Bank', nameEn: 'Bank borrowings', type: 'liability', normal: 'credit' },
  share_capital: { code: 'share_capital', name: 'Modal Disetor', nameEn: 'Share capital', type: 'equity', normal: 'credit' },
  retained: { code: 'retained', name: 'Laba Ditahan', nameEn: 'Retained earnings', type: 'equity', normal: 'credit' },
  drawings: { code: 'drawings', name: 'Prive / Dividen', nameEn: 'Drawings and dividends', type: 'equity', normal: 'debit' },
  opening_adjust: { code: 'opening_adjust', name: 'Penyesuaian Saldo Awal', nameEn: 'Opening balance adjustment', type: 'equity', normal: 'credit' },
  sales: { code: 'sales', name: 'Pendapatan Penjualan', nameEn: 'Sales revenue', type: 'revenue', normal: 'credit' },
  service: { code: 'service', name: 'Pendapatan Jasa', nameEn: 'Service revenue', type: 'revenue', normal: 'credit' },
  other_income: { code: 'other_income', name: 'Pendapatan Lain-lain', nameEn: 'Other income', type: 'revenue', normal: 'credit' },
  finance_income: { code: 'finance_income', name: 'Pendapatan Keuangan', nameEn: 'Finance income', type: 'revenue', normal: 'credit' },
  cogs: { code: 'cogs', name: 'Harga Pokok Penjualan', nameEn: 'Cost of goods sold', type: 'expense', normal: 'debit' },
  salary: { code: 'salary', name: 'Beban Gaji & Upah', nameEn: 'Employee benefits', type: 'expense', normal: 'debit' },
  rent: { code: 'rent', name: 'Beban Sewa', nameEn: 'Lease expense', type: 'expense', normal: 'debit' },
  utilities: { code: 'utilities', name: 'Beban Listrik & Air', nameEn: 'Utilities', type: 'expense', normal: 'debit' },
  marketing: { code: 'marketing', name: 'Beban Pemasaran', nameEn: 'Marketing', type: 'expense', normal: 'debit' },
  transport: { code: 'transport', name: 'Beban Transportasi', nameEn: 'Transportation', type: 'expense', normal: 'debit' },
  office: { code: 'office', name: 'Beban Perlengkapan Kantor', nameEn: 'Office supplies', type: 'expense', normal: 'debit' },
  professional: { code: 'professional', name: 'Beban Profesional', nameEn: 'Professional fees', type: 'expense', normal: 'debit' },
  insurance: { code: 'insurance', name: 'Beban Asuransi', nameEn: 'Insurance', type: 'expense', normal: 'debit' },
  communication: { code: 'communication', name: 'Beban Komunikasi', nameEn: 'Communication', type: 'expense', normal: 'debit' },
  travel: { code: 'travel', name: 'Beban Perjalanan Dinas', nameEn: 'Travel', type: 'expense', normal: 'debit' },
  training: { code: 'training', name: 'Beban Pelatihan', nameEn: 'Training', type: 'expense', normal: 'debit' },
  tax_expense: { code: 'tax_expense', name: 'Beban Pajak Penghasilan', nameEn: 'Income tax expense', type: 'expense', normal: 'debit' },
  interest: { code: 'interest', name: 'Beban Bunga', nameEn: 'Finance costs', type: 'expense', normal: 'debit' },
  depreciation: { code: 'depreciation', name: 'Beban Penyusutan', nameEn: 'Depreciation', type: 'expense', normal: 'debit' },
  donation: { code: 'donation', name: 'Beban Sumbangan', nameEn: 'Donations', type: 'expense', normal: 'debit' },
  misc: { code: 'misc', name: 'Beban Lain-lain', nameEn: 'Other expenses', type: 'expense', normal: 'debit' },
};

export const ASSET_CODES: AccountCode[] = ['cash', 'receivable', 'inventory', 'equipment', 'vehicle', 'accum_depr'];
export const LIABILITY_CODES: AccountCode[] = ['payables', 'loan'];
export const EQUITY_CODES: AccountCode[] = ['share_capital', 'retained', 'drawings', 'opening_adjust'];
export const REVENUE_CODES: AccountCode[] = ['sales', 'service', 'other_income', 'finance_income'];
export const EXPENSE_CODES: AccountCode[] = [
  'cogs', 'salary', 'rent', 'utilities', 'marketing', 'transport', 'office', 'professional',
  'insurance', 'communication', 'travel', 'training', 'tax_expense', 'interest', 'depreciation', 'donation', 'misc',
];

export type FlowType = 'operating' | 'investing' | 'financing' | 'none';
export type StatementGroup = 'revenue' | 'cogs' | 'opex' | 'interest' | 'tax' | 'capex' | 'financing' | 'equity' | 'working_capital' | 'noncash' | 'inventory';

export interface CategoryMeta {
  id: string;
  label: string;
  labelEn: string;
  debit: AccountCode;
  credit: AccountCode;
  flow: FlowType;
  statement: StatementGroup;
  allowCredit?: boolean;
  cashGroup: 'customer' | 'inventory' | 'operating' | 'interest_tax' | 'payables' | 'capex' | 'financing_in' | 'financing_out' | 'none';
}

export const CATEGORIES: Record<string, CategoryMeta> = {
  sales: {
    id: 'sales', label: 'Penjualan', labelEn: 'Sales', debit: 'cash', credit: 'sales',
    flow: 'operating', statement: 'revenue', allowCredit: true, cashGroup: 'customer',
  },
  service: {
    id: 'service', label: 'Pendapatan Jasa', labelEn: 'Service revenue', debit: 'cash', credit: 'service',
    flow: 'operating', statement: 'revenue', allowCredit: true, cashGroup: 'customer',
  },
  other_income: {
    id: 'other_income', label: 'Pendapatan Lain-lain', labelEn: 'Other income', debit: 'cash', credit: 'other_income',
    flow: 'operating', statement: 'revenue', cashGroup: 'customer',
  },
  finance_income: {
    id: 'finance_income', label: 'Pendapatan Bunga', labelEn: 'Finance income', debit: 'cash', credit: 'finance_income',
    flow: 'operating', statement: 'revenue', cashGroup: 'customer',
  },
  cogs: {
    id: 'cogs', label: 'Harga Pokok Penjualan', labelEn: 'Cost of goods sold', debit: 'cogs', credit: 'inventory',
    flow: 'none', statement: 'cogs', cashGroup: 'none',
  },
  inventory: {
    id: 'inventory', label: 'Pembelian Persediaan', labelEn: 'Inventory purchase', debit: 'inventory', credit: 'cash',
    flow: 'operating', statement: 'inventory', allowCredit: true, cashGroup: 'inventory',
  },
  salary: { id: 'salary', label: 'Gaji & Upah', labelEn: 'Salaries', debit: 'salary', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  rent: { id: 'rent', label: 'Sewa', labelEn: 'Rent', debit: 'rent', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  utilities: { id: 'utilities', label: 'Listrik & Air', labelEn: 'Utilities', debit: 'utilities', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  marketing: { id: 'marketing', label: 'Pemasaran', labelEn: 'Marketing', debit: 'marketing', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  transport: { id: 'transport', label: 'Transportasi', labelEn: 'Transportation', debit: 'transport', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  office: { id: 'office', label: 'Perlengkapan Kantor', labelEn: 'Office supplies', debit: 'office', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  professional: { id: 'professional', label: 'Jasa Profesional', labelEn: 'Professional fees', debit: 'professional', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  insurance: { id: 'insurance', label: 'Asuransi', labelEn: 'Insurance', debit: 'insurance', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  communication: { id: 'communication', label: 'Komunikasi & Internet', labelEn: 'Communication', debit: 'communication', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  travel: { id: 'travel', label: 'Perjalanan Dinas', labelEn: 'Travel', debit: 'travel', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  training: { id: 'training', label: 'Pelatihan', labelEn: 'Training', debit: 'training', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  tax_expense: { id: 'tax_expense', label: 'Pajak Penghasilan', labelEn: 'Income tax', debit: 'tax_expense', credit: 'cash', flow: 'operating', statement: 'tax', allowCredit: true, cashGroup: 'interest_tax' },
  interest: { id: 'interest', label: 'Bunga & Biaya Keuangan', labelEn: 'Interest', debit: 'interest', credit: 'cash', flow: 'operating', statement: 'interest', allowCredit: true, cashGroup: 'interest_tax' },
  depreciation: { id: 'depreciation', label: 'Penyusutan', labelEn: 'Depreciation', debit: 'depreciation', credit: 'accum_depr', flow: 'none', statement: 'noncash', cashGroup: 'none' },
  donation: { id: 'donation', label: 'Sumbangan', labelEn: 'Donations', debit: 'donation', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  misc: { id: 'misc', label: 'Beban Lain-lain', labelEn: 'Other expenses', debit: 'misc', credit: 'cash', flow: 'operating', statement: 'opex', allowCredit: true, cashGroup: 'operating' },
  equipment: { id: 'equipment', label: 'Pembelian Peralatan', labelEn: 'Equipment purchase', debit: 'equipment', credit: 'cash', flow: 'investing', statement: 'capex', cashGroup: 'capex' },
  vehicle: { id: 'vehicle', label: 'Pembelian Kendaraan', labelEn: 'Vehicle purchase', debit: 'vehicle', credit: 'cash', flow: 'investing', statement: 'capex', cashGroup: 'capex' },
  loan_received: { id: 'loan_received', label: 'Pinjaman Diterima', labelEn: 'Loan received', debit: 'cash', credit: 'loan', flow: 'financing', statement: 'financing', cashGroup: 'financing_in' },
  loan_payment: { id: 'loan_payment', label: 'Angsuran Pokok Pinjaman', labelEn: 'Loan repayment', debit: 'loan', credit: 'cash', flow: 'financing', statement: 'financing', cashGroup: 'financing_out' },
  capital: { id: 'capital', label: 'Setoran Modal', labelEn: 'Capital contribution', debit: 'cash', credit: 'share_capital', flow: 'financing', statement: 'equity', cashGroup: 'financing_in' },
  dividend: { id: 'dividend', label: 'Dividen / Prive', labelEn: 'Dividends / drawings', debit: 'drawings', credit: 'cash', flow: 'financing', statement: 'equity', cashGroup: 'financing_out' },
  receivable_receipt: { id: 'receivable_receipt', label: 'Penerimaan Piutang', labelEn: 'Collection of receivables', debit: 'cash', credit: 'receivable', flow: 'operating', statement: 'working_capital', cashGroup: 'customer' },
  payable_payment: { id: 'payable_payment', label: 'Pembayaran Utang Usaha', labelEn: 'Payment of payables', debit: 'payables', credit: 'cash', flow: 'operating', statement: 'working_capital', cashGroup: 'payables' },
};

export const CATEGORY_ORDER = [
  'sales', 'service', 'other_income', 'finance_income',
  'cogs', 'inventory',
  'salary', 'rent', 'utilities', 'marketing', 'transport', 'office', 'professional', 'insurance', 'communication', 'travel', 'training', 'donation', 'misc',
  'interest', 'tax_expense', 'depreciation',
  'equipment', 'vehicle',
  'loan_received', 'loan_payment', 'capital', 'dividend',
  'receivable_receipt', 'payable_payment',
];

export function categoryLabel(id: string): string {
  return CATEGORIES[id]?.label ?? id;
}

export function accountName(code: AccountCode): string {
  return ACCOUNTS[code]?.name ?? code;
}

export interface ResolvedEntry {
  debit: AccountCode;
  credit: AccountCode;
  flow: FlowType;
  cashGroup: CategoryMeta['cashGroup'];
  category: CategoryMeta;
}

/** Resolve debit/credit accounts for a category, honouring accrual (credit) transactions. */
export function resolveEntry(categoryId: string, payment: 'cash' | 'credit' = 'cash'): ResolvedEntry | null {
  const cat = CATEGORIES[categoryId];
  if (!cat) return null;
  let debit = cat.debit;
  let credit = cat.credit;
  if (payment === 'credit' && cat.allowCredit) {
    if (cat.debit === 'cash') debit = 'receivable';
    if (cat.credit === 'cash') credit = 'payables';
  }
  return { debit, credit, flow: cat.flow, cashGroup: cat.cashGroup, category: cat };
}
