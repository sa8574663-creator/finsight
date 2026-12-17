import type { AccountCode } from './accounts';

export type SourceType = 'image' | 'document' | 'audio' | 'story' | 'manual' | 'sample';
export type PaymentType = 'cash' | 'credit';
export type TxStatus = 'pending' | 'approved';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // original amount, always positive
  currency: string;
  amountBase: number; // amount in base currency
  category: string;
  payment: PaymentType;
  source: SourceType;
  sourceName?: string;
  confidence?: number;
  status: TxStatus;
  note?: string;
  createdAt: string;
}

export interface OpeningBalances {
  cash: number;
  receivable: number;
  inventory: number;
  equipment: number;
  vehicle: number;
  accum_depr: number;
  payables: number;
  loan: number;
  share_capital: number;
  retained: number;
}

export interface Settings {
  companyName: string;
  tagline: string;
  address: string;
  taxId: string;
  industry: string;
  baseCurrency: string;
  startDate: string;
  endDate: string;
  taxRate: number;
  fx: Record<string, number>;
  opening: OpeningBalances;
}

export interface CompanyInfo {
  name: string;
  tagline: string;
  address: string;
  taxId: string;
  industry: string;
}

export interface InsightSection {
  headline: string;
  summary: string;
  strengths: string[];
  risks: string[];
  recommendations: string[];
  notes: string;
  generatedAt: string;
}

export interface DB {
  version: 1;
  demo: boolean;
  createdAt: string;
  updatedAt: string;
  settings: Settings;
  transactions: Transaction[];
  insights: InsightSection | null;
}

export interface EntryLine {
  txId: string;
  date: string;
  description: string;
  account: AccountCode;
  debit: number;
  credit: number;
  category: string;
  flow: 'operating' | 'investing' | 'financing' | 'none';
  cashGroup: string;
}
