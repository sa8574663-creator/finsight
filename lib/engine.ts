import {
  ACCOUNTS, ASSET_CODES, CATEGORIES, EQUITY_CODES, EXPENSE_CODES, LIABILITY_CODES,
  REVENUE_CODES, resolveEntry, type AccountCode,
} from './accounts';
import type { EntryLine, Settings, Transaction } from './types';

export interface ReportLine {
  key: string;
  label: string;
  labelEn?: string;
  amount: number;
  level: 0 | 1 | 2;
  bold?: boolean;
  rule?: 'thin' | 'double' | 'none';
  kind?: 'header' | 'line' | 'subtotal' | 'total';
  muted?: boolean;
}

export interface IncomeStatement {
  lines: ReportLine[];
  revenue: number;
  cogs: number;
  grossProfit: number;
  opex: number;
  ebitda: number;
  depreciation: number;
  ebit: number;
  financeCosts: number;
  pbt: number;
  taxExpense: number;
  netProfit: number;
}

export interface CashFlow {
  lines: ReportLine[];
  cfo: number;
  cfi: number;
  cff: number;
  netChange: number;
  openingCash: number;
  closingCash: number;
  ledgerCash: number;
  reconciled: boolean;
}

export interface TrialRow {
  code: AccountCode;
  name: string;
  nameEn: string;
  type: string;
  openingDebit: number;
  openingCredit: number;
  movementDebit: number;
  movementCredit: number;
  closingDebit: number;
  closingCredit: number;
}

export interface TrialBalance {
  rows: TrialRow[];
  totalOpeningDebit: number;
  totalOpeningCredit: number;
  totalMovementDebit: number;
  totalMovementCredit: number;
  totalClosingDebit: number;
  totalClosingCredit: number;
  balanced: boolean;
}

export interface Ratio {
  key: string;
  label: string;
  labelEn: string;
  value: number;
  display: string;
  note: string;
}

export interface MonthlyPoint {
  key: string; // YYYY-MM
  label: string; // Jan
  revenue: number;
  expense: number;
  net: number;
}

export interface BreakdownItem {
  key: string;
  label: string;
  amount: number;
  percent: number;
}

export interface GeneralLedgerEntry {
  txId: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  category: string;
}

export interface AccountLedger {
  code: AccountCode;
  name: string;
  opening: number;
  closing: number;
  entries: GeneralLedgerEntry[];
}

export interface Reports {
  period: { start: string; end: string; months: number; outsideCount: number };
  income: IncomeStatement;
  balance: ReportLine[];
  equity: ReportLine[];
  balanceCheck: { assets: number; liabilities: number; equity: number; diff: number; balanced: boolean };
  cashFlow: CashFlow;
  trial: TrialBalance;
  ratios: Ratio[];
  monthly: MonthlyPoint[];
  topExpenses: BreakdownItem[];
  revenueBreakdown: BreakdownItem[];
  kpis: Record<string, number>;
  ledger: AccountLedger[];
  counts: { transactions: number; pending: number; sources: Record<string, number> };
}

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function baseAmount(tx: Transaction, settings: Settings): number {
  if (tx.currency === settings.baseCurrency) return tx.amount;
  const rate = settings.fx?.[tx.currency] ?? 1;
  return tx.amount * rate;
}

export function buildEntryLines(txs: Transaction[], settings: Settings): EntryLine[] {
  const lines: EntryLine[] = [];
  for (const tx of txs) {
    const resolved = resolveEntry(tx.category, tx.payment);
    if (!resolved) continue;
    const amount = baseAmount(tx, settings);
    lines.push({
      txId: tx.id,
      date: tx.date,
      description: tx.description,
      account: resolved.debit,
      debit: amount,
      credit: 0,
      category: tx.category,
      flow: resolved.flow,
      cashGroup: resolved.cashGroup,
    });
    lines.push({
      txId: tx.id,
      date: tx.date,
      description: tx.description,
      account: resolved.credit,
      debit: 0,
      credit: amount,
      category: tx.category,
      flow: resolved.flow,
      cashGroup: resolved.cashGroup,
    });
  }
  return lines;
}

function monthKey(date: string): string {
  return date.slice(0, 7);
}

function monthsBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let [y, m] = start.slice(0, 7).split('-').map(Number);
  const [ey, em] = end.slice(0, 7).split('-').map(Number);
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 240) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    guard += 1;
  }
  return out;
}

function signed(codes: AccountCode[], balances: Partial<Record<AccountCode, number>>): number {
  return codes.reduce((sum, code) => sum + (balances[code] ?? 0), 0);
}

export function computeReports(allTxs: Transaction[], settings: Settings): Reports {
  const { startDate, endDate } = settings;
  const periodTxs = allTxs.filter((t) => t.date >= startDate && t.date <= endDate);
  const outsideCount = allTxs.length - periodTxs.length;
  const lines = buildEntryLines(periodTxs, settings);

  // Signed opening balances (debit positive, credit negative)
  const openingSigned: Partial<Record<AccountCode, number>> = {};
  for (const [key, value] of Object.entries(settings.opening ?? {})) {
    const code = key as AccountCode;
    const meta = ACCOUNTS[code];
    if (!meta) continue;
    openingSigned[code] = (value ?? 0) * (meta.normal === 'debit' ? 1 : -1);
  }

  const movementDebit: Partial<Record<AccountCode, number>> = {};
  const movementCredit: Partial<Record<AccountCode, number>> = {};
  for (const line of lines) {
    movementDebit[line.account] = (movementDebit[line.account] ?? 0) + line.debit;
    movementCredit[line.account] = (movementCredit[line.account] ?? 0) + line.credit;
  }

  const closingSigned: Partial<Record<AccountCode, number>> = {};
  for (const code of Object.keys(ACCOUNTS) as AccountCode[]) {
    closingSigned[code] = (openingSigned[code] ?? 0) + (movementDebit[code] ?? 0) - (movementCredit[code] ?? 0);
  }

  const accountBalance = (code: AccountCode) => closingSigned[code] ?? 0;
  const periodNet = (code: AccountCode) => (movementCredit[code] ?? 0) - (movementDebit[code] ?? 0); // credit - debit
  const periodExpense = (code: AccountCode) => (movementDebit[code] ?? 0) - (movementCredit[code] ?? 0); // debit - credit

  // ---------- Income statement ----------
  const revenueByAccount = REVENUE_CODES.map((code) => ({
    code,
    label: ACCOUNTS[code].name,
    labelEn: ACCOUNTS[code].nameEn,
    amount: Math.max(0, periodNet(code)),
  }));
  const revenue = revenueByAccount.reduce((s, r) => s + r.amount, 0);

  const cogsAmount = Math.max(0, periodExpense('cogs'));
  const opexAccounts: AccountCode[] = EXPENSE_CODES.filter(
    (c) => !['cogs', 'interest', 'tax_expense', 'depreciation'].includes(c),
  );
  const opexLines = opexAccounts
    .map((code) => ({
      code,
      label: ACCOUNTS[code].name,
      labelEn: ACCOUNTS[code].nameEn,
      amount: Math.max(0, periodExpense(code)),
    }))
    .filter((r) => r.amount !== 0);
  const opex = opexLines.reduce((s, r) => s + r.amount, 0);
  const depreciation = Math.max(0, periodExpense('depreciation'));
  const financeCosts = Math.max(0, periodExpense('interest'));
  const taxExpense = Math.max(0, periodExpense('tax_expense'));

  const grossProfit = revenue - cogsAmount;
  const ebitda = grossProfit - opex;
  const ebit = ebitda - depreciation;
  const pbt = ebit - financeCosts;
  const netProfit = pbt - taxExpense;

  const incomeLines: ReportLine[] = [];
  incomeLines.push({ key: 'revenue-header', label: 'PENDAPATAN', labelEn: 'REVENUE', amount: 0, level: 0, kind: 'header', bold: true });
  for (const r of revenueByAccount) {
    if (r.amount !== 0) incomeLines.push({ key: r.code, label: r.label, labelEn: r.labelEn, amount: r.amount, level: 1 });
  }
  incomeLines.push({ key: 'revenue-total', label: 'Total Pendapatan', labelEn: 'Total revenue', amount: revenue, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  incomeLines.push({ key: 'cogs', label: 'Harga Pokok Penjualan', labelEn: 'Cost of goods sold', amount: -cogsAmount, level: 1 });
  incomeLines.push({ key: 'gross', label: 'LABA KOTOR', labelEn: 'Gross profit', amount: grossProfit, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  incomeLines.push({ key: 'opex-header', label: 'BEBAN USAHA', labelEn: 'OPERATING EXPENSES', amount: 0, level: 0, kind: 'header', bold: true });
  for (const r of opexLines) {
    incomeLines.push({ key: r.code, label: r.label, labelEn: r.labelEn, amount: -r.amount, level: 1 });
  }
  incomeLines.push({ key: 'opex-total', label: 'Total Beban Usaha', labelEn: 'Total operating expenses', amount: -opex, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  incomeLines.push({ key: 'ebitda', label: 'Laba Sebelum Penyusutan (EBITDA)', labelEn: 'EBITDA', amount: ebitda, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  incomeLines.push({ key: 'depreciation', label: 'Beban Penyusutan', labelEn: 'Depreciation and amortisation', amount: -depreciation, level: 1 });
  incomeLines.push({ key: 'ebit', label: 'LABA OPERASIONAL (EBIT)', labelEn: 'Operating profit', amount: ebit, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  incomeLines.push({ key: 'interest', label: 'Beban Bunga', labelEn: 'Finance costs', amount: -financeCosts, level: 1 });
  incomeLines.push({ key: 'pbt', label: 'LABA SEBELUM PAJAK', labelEn: 'Profit before tax', amount: pbt, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  incomeLines.push({ key: 'tax', label: 'Beban Pajak Penghasilan', labelEn: 'Income tax expense', amount: -taxExpense, level: 1 });
  incomeLines.push({ key: 'net', label: 'LABA BERSIH TAHUN BERJALAN', labelEn: 'Profit for the period', amount: netProfit, level: 1, bold: true, kind: 'total', rule: 'double' });

  // ---------- Balance sheet ----------
  const currentAssets: AccountCode[] = ['cash', 'receivable', 'inventory'];
  const nonCurrentAssets: AccountCode[] = ['equipment', 'vehicle', 'accum_depr'];
  const totalCurrentAssets = signed(currentAssets, closingSigned);
  const totalNonCurrentAssets = signed(nonCurrentAssets, closingSigned);
  const totalAssets = totalCurrentAssets + totalNonCurrentAssets;
  const totalCurrentLiabilities = Math.max(0, -(closingSigned.payables ?? 0));
  const totalNonCurrentLiabilities = Math.max(0, -(closingSigned.loan ?? 0));
  const totalLiabilities = totalCurrentLiabilities + totalNonCurrentLiabilities;

  const equityExAdjust = signed(['share_capital', 'retained', 'drawings'], closingSigned);
  // Aset = Liabilitas + Ekuitas. Ekuitas = -(modal + laba ditahan + prive + penyesuaian) + laba periode.
  const openingAdjustSigned = totalLiabilities - equityExAdjust + netProfit - totalAssets;
  closingSigned.opening_adjust = openingAdjustSigned;

  const equityAmount = (code: AccountCode) => -(closingSigned[code] ?? 0);
  const openingAdjustAmount = -openingAdjustSigned;
  const totalEquity = equityAmount('share_capital') + equityAmount('retained') + openingAdjustAmount + equityAmount('drawings') + netProfit;
  const totalLiabilitiesEquity = totalLiabilities + totalEquity;
  const diff = totalAssets - totalLiabilitiesEquity;

  const openingEquity = -(
    (openingSigned.share_capital ?? 0) + (openingSigned.retained ?? 0) + openingAdjustSigned
  );
  const capitalContribution = (movementCredit.share_capital ?? 0) - (movementDebit.share_capital ?? 0);
  const dividendsPaid = (movementDebit.drawings ?? 0) - (movementCredit.drawings ?? 0);
  const closingEquity = openingEquity + capitalContribution + netProfit - dividendsPaid;

  const equity: ReportLine[] = [];
  equity.push({ key: 'opening-equity', label: 'Saldo Awal Ekuitas', labelEn: 'Opening equity', amount: openingEquity, level: 1 });
  equity.push({ key: 'capital', label: 'Setoran Modal', labelEn: 'Capital contributions', amount: capitalContribution, level: 1 });
  equity.push({ key: 'current-profit', label: 'Laba Bersih Tahun Berjalan', labelEn: 'Profit for the period', amount: netProfit, level: 1 });
  equity.push({ key: 'dividends', label: 'Dividen / Prive', labelEn: 'Dividends and drawings', amount: -dividendsPaid, level: 1 });
  equity.push({ key: 'closing-equity', label: 'SALDO AKHIR EKUITAS', labelEn: 'Closing equity', amount: closingEquity, level: 1, bold: true, kind: 'total', rule: 'double' });

  const balance: ReportLine[] = [];
  const push = (line: ReportLine) => balance.push(line);
  push({ key: 'ca-header', label: 'ASET LANCAR', labelEn: 'CURRENT ASSETS', amount: 0, level: 0, kind: 'header', bold: true });
  for (const code of currentAssets) {
    push({ key: code, label: ACCOUNTS[code].name, labelEn: ACCOUNTS[code].nameEn, amount: closingSigned[code] ?? 0, level: 1 });
  }
  push({ key: 'ca-total', label: 'Total Aset Lancar', labelEn: 'Total current assets', amount: totalCurrentAssets, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  push({ key: 'nca-header', label: 'ASET TIDAK LANCAR', labelEn: 'NON-CURRENT ASSETS', amount: 0, level: 0, kind: 'header', bold: true });
  for (const code of nonCurrentAssets) {
    push({ key: code, label: ACCOUNTS[code].name, labelEn: ACCOUNTS[code].nameEn, amount: closingSigned[code] ?? 0, level: 1 });
  }
  push({ key: 'nca-total', label: 'Total Aset Tidak Lancar', labelEn: 'Total non-current assets', amount: totalNonCurrentAssets, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  push({ key: 'assets-total', label: 'TOTAL ASET', labelEn: 'TOTAL ASSETS', amount: totalAssets, level: 1, bold: true, kind: 'total', rule: 'double' });

  push({ key: 'cl-header', label: 'LIABILITAS JANGKA PENDEK', labelEn: 'CURRENT LIABILITIES', amount: 0, level: 0, kind: 'header', bold: true });
  push({ key: 'payables', label: ACCOUNTS.payables.name, labelEn: ACCOUNTS.payables.nameEn, amount: totalCurrentLiabilities, level: 1 });
  push({ key: 'cl-total', label: 'Total Liabilitas Jangka Pendek', labelEn: 'Total current liabilities', amount: totalCurrentLiabilities, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  push({ key: 'ncl-header', label: 'LIABILITAS JANGKA PANJANG', labelEn: 'NON-CURRENT LIABILITIES', amount: 0, level: 0, kind: 'header', bold: true });
  push({ key: 'loan', label: ACCOUNTS.loan.name, labelEn: ACCOUNTS.loan.nameEn, amount: totalNonCurrentLiabilities, level: 1 });
  push({ key: 'ncl-total', label: 'Total Liabilitas Jangka Panjang', labelEn: 'Total non-current liabilities', amount: totalNonCurrentLiabilities, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  push({ key: 'liabilities-total', label: 'TOTAL LIABILITAS', labelEn: 'TOTAL LIABILITIES', amount: totalLiabilities, level: 1, bold: true, kind: 'total', rule: 'double' });

  push({ key: 'eq-header', label: 'EKUITAS', labelEn: 'EQUITY', amount: 0, level: 0, kind: 'header', bold: true });
  push({ key: 'share_capital', label: ACCOUNTS.share_capital.name, labelEn: ACCOUNTS.share_capital.nameEn, amount: equityAmount('share_capital'), level: 1 });
  push({ key: 'retained', label: ACCOUNTS.retained.name, labelEn: ACCOUNTS.retained.nameEn, amount: equityAmount('retained'), level: 1 });
  if (Math.abs(openingAdjustAmount) > 0.5) {
    push({ key: 'opening_adjust', label: ACCOUNTS.opening_adjust.name, labelEn: ACCOUNTS.opening_adjust.nameEn, amount: openingAdjustAmount, level: 1, muted: true });
  }
  push({ key: 'current-result', label: 'Saldo Laba Tahun Berjalan', labelEn: 'Result for the period', amount: netProfit, level: 1 });
  push({ key: 'drawings', label: ACCOUNTS.drawings.name, labelEn: ACCOUNTS.drawings.nameEn, amount: equityAmount('drawings'), level: 1 });
  push({ key: 'equity-total', label: 'TOTAL EKUITAS', labelEn: 'TOTAL EQUITY', amount: totalEquity, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  push({ key: 'le-total', label: 'TOTAL LIABILITAS & EKUITAS', labelEn: 'TOTAL LIABILITIES AND EQUITY', amount: totalLiabilitiesEquity, level: 1, bold: true, kind: 'total', rule: 'double' });

  // ---------- Cash flow (direct method) ----------
  const cashGroups: Record<string, number> = {};
  for (const line of lines) {
    if (line.debit === 0 && line.credit === 0) continue;
    let delta = 0;
    if (line.account === 'cash') delta = line.debit - line.credit;
    if (delta !== 0) {
      cashGroups[line.cashGroup] = (cashGroups[line.cashGroup] ?? 0) + delta;
    }
  }
  const operatingIn = (cashGroups.customer ?? 0);
  const inventoryOut = cashGroups.inventory ?? 0;
  const operatingOut = cashGroups.operating ?? 0;
  const interestTaxOut = cashGroups.interest_tax ?? 0;
  const payablesOut = cashGroups.payables ?? 0;
  const capex = cashGroups.capex ?? 0;
  const financingIn = cashGroups.financing_in ?? 0;
  const financingOut = cashGroups.financing_out ?? 0;

  const cfo = operatingIn + inventoryOut + operatingOut + interestTaxOut + payablesOut;
  const cfi = capex;
  const cff = financingIn + financingOut;
  const netChange = cfo + cfi + cff;
  const openingCash = settings.opening?.cash ?? 0;
  const closingCash = openingCash + netChange;
  const ledgerCash = closingSigned.cash ?? 0;

  const cashFlowLines: ReportLine[] = [];
  cashFlowLines.push({ key: 'cfo-header', label: 'AKTIVITAS OPERASI', labelEn: 'OPERATING ACTIVITIES', amount: 0, level: 0, kind: 'header', bold: true });
  cashFlowLines.push({ key: 'customer', label: 'Penerimaan dari pelanggan', labelEn: 'Cash received from customers', amount: operatingIn, level: 1 });
  cashFlowLines.push({ key: 'inventory', label: 'Pembelian persediaan', labelEn: 'Payments for inventory', amount: inventoryOut, level: 1 });
  cashFlowLines.push({ key: 'operating', label: 'Pembayaran beban usaha', labelEn: 'Payments for operating expenses', amount: operatingOut, level: 1 });
  cashFlowLines.push({ key: 'interest_tax', label: 'Pembayaran bunga & pajak', labelEn: 'Interest and taxes paid', amount: interestTaxOut, level: 1 });
  cashFlowLines.push({ key: 'payables', label: 'Pembayaran utang usaha', labelEn: 'Payments to suppliers', amount: payablesOut, level: 1 });
  cashFlowLines.push({ key: 'cfo', label: 'Arus Kas Bersih dari Aktivitas Operasi', labelEn: 'Net cash from operating activities', amount: cfo, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  cashFlowLines.push({ key: 'cfi-header', label: 'AKTIVITAS INVESTASI', labelEn: 'INVESTING ACTIVITIES', amount: 0, level: 0, kind: 'header', bold: true });
  cashFlowLines.push({ key: 'capex', label: 'Pembelian aset tetap', labelEn: 'Purchase of property and equipment', amount: capex, level: 1 });
  cashFlowLines.push({ key: 'cfi', label: 'Arus Kas Bersih dari Aktivitas Investasi', labelEn: 'Net cash from investing activities', amount: cfi, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  cashFlowLines.push({ key: 'cff-header', label: 'AKTIVITAS PENDANAAN', labelEn: 'FINANCING ACTIVITIES', amount: 0, level: 0, kind: 'header', bold: true });
  cashFlowLines.push({ key: 'financing_in', label: 'Setoran modal & pinjaman diterima', labelEn: 'Capital contributions and borrowings', amount: financingIn, level: 1 });
  cashFlowLines.push({ key: 'financing_out', label: 'Pembayaran pinjaman & dividen', labelEn: 'Repayment of borrowings and dividends', amount: financingOut, level: 1 });
  cashFlowLines.push({ key: 'cff', label: 'Arus Kas Bersih dari Aktivitas Pendanaan', labelEn: 'Net cash from financing activities', amount: cff, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  cashFlowLines.push({ key: 'net-change', label: 'PERUBAHAN BERSIH KAS', labelEn: 'Net change in cash', amount: netChange, level: 1, bold: true, kind: 'subtotal', rule: 'thin' });
  cashFlowLines.push({ key: 'opening-cash', label: 'Kas pada awal periode', labelEn: 'Cash at beginning of period', amount: openingCash, level: 1 });
  cashFlowLines.push({ key: 'closing-cash', label: 'KAS PADA AKHIR PERIODE', labelEn: 'CASH AT END OF PERIOD', amount: closingCash, level: 1, bold: true, kind: 'total', rule: 'double' });
  cashFlowLines.push({ key: 'ledger-cash', label: 'Kas per buku besar', labelEn: 'Cash per general ledger', amount: ledgerCash, level: 1, muted: true });

  // ---------- Trial balance ----------
  const codes = Object.keys(ACCOUNTS) as AccountCode[];
  const order = [...ASSET_CODES, ...LIABILITY_CODES, ...EQUITY_CODES, ...REVENUE_CODES, ...EXPENSE_CODES];
  const rows: TrialRow[] = order
    .filter((code) => codes.includes(code))
    .map((code) => {
      const open = openingSigned[code] ?? 0;
      const mvD = movementDebit[code] ?? 0;
      const mvC = movementCredit[code] ?? 0;
      const close = closingSigned[code] ?? 0;
      return {
        code,
        name: ACCOUNTS[code].name,
        nameEn: ACCOUNTS[code].nameEn,
        type: ACCOUNTS[code].type,
        openingDebit: open > 0 ? open : 0,
        openingCredit: open < 0 ? -open : 0,
        movementDebit: mvD,
        movementCredit: mvC,
        closingDebit: close > 0 ? close : 0,
        closingCredit: close < 0 ? -close : 0,
      };
    })
    .filter((r) => r.openingDebit || r.openingCredit || r.movementDebit || r.movementCredit || r.closingDebit || r.closingCredit);

  const sum = (key: keyof TrialRow) => rows.reduce((s, r) => s + (r[key] as number), 0);
  const trial: TrialBalance = {
    rows,
    totalOpeningDebit: sum('openingDebit'),
    totalOpeningCredit: sum('openingCredit'),
    totalMovementDebit: sum('movementDebit'),
    totalMovementCredit: sum('movementCredit'),
    totalClosingDebit: sum('closingDebit'),
    totalClosingCredit: sum('closingCredit'),
    balanced: false,
  };
  trial.balanced = Math.abs(trial.totalClosingDebit - trial.totalClosingCredit) < 0.5
    && Math.abs(trial.totalMovementDebit - trial.totalMovementCredit) < 0.5;

  // ---------- Monthly series ----------
  const months = monthsBetween(startDate, endDate);
  const monthly: MonthlyPoint[] = months.map((key) => {
    const rev = lines
      .filter((l) => monthKey(l.date) === key && REVENUE_CODES.includes(l.account))
      .reduce((s, l) => s + l.credit, 0);
    const exp = lines
      .filter((l) => monthKey(l.date) === key && EXPENSE_CODES.includes(l.account))
      .reduce((s, l) => s + l.debit, 0);
    return {
      key,
      label: `${MONTHS_ID[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`,
      revenue: rev,
      expense: exp,
      net: rev - exp,
    };
  });

  // ---------- Breakdowns ----------
  const expenseByCategory: Record<string, number> = {};
  const revenueByCategory: Record<string, number> = {};
  for (const line of lines) {
    if (EXPENSE_CODES.includes(line.account) && line.debit > 0) {
      expenseByCategory[line.category] = (expenseByCategory[line.category] ?? 0) + line.debit;
    }
    if (REVENUE_CODES.includes(line.account) && line.credit > 0) {
      revenueByCategory[line.category] = (revenueByCategory[line.category] ?? 0) + line.credit;
    }
  }
  const totalExpense = Object.values(expenseByCategory).reduce((s, v) => s + v, 0);
  const totalRevenueCat = Object.values(revenueByCategory).reduce((s, v) => s + v, 0);
  const topExpenses: BreakdownItem[] = Object.entries(expenseByCategory)
    .map(([key, amount]) => ({
      key,
      label: CATEGORIES[key]?.label ?? key,
      amount,
      percent: totalExpense ? (amount / totalExpense) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
  const revenueBreakdown: BreakdownItem[] = Object.entries(revenueByCategory)
    .map(([key, amount]) => ({
      key,
      label: CATEGORIES[key]?.label ?? key,
      amount,
      percent: totalRevenueCat ? (amount / totalRevenueCat) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // ---------- Ratios ----------
  const currentLiab = totalCurrentLiabilities;
  const quickAssets = totalCurrentAssets - (closingSigned.inventory ?? 0);
  const debt = totalLiabilities;
  const avgEquity = totalEquity || 1;
  const avgAssets = totalAssets || 1;
  const periodMonths = Math.max(1, months.length);
  const monthlyBurn = (cogsAmount + opex + financeCosts + taxExpense) / periodMonths;
  const ratio = (
    key: string,
    label: string,
    labelEn: string,
    value: number,
    display: string,
    note: string,
  ): Ratio => ({ key, label, labelEn, value, display, note });
  const ratios: Ratio[] = [
    ratio('current', 'Rasio Lancar', 'Current ratio', currentLiab ? totalCurrentAssets / currentLiab : 0, currentLiab ? `${(totalCurrentAssets / currentLiab).toFixed(2)}×` : 'n/a', 'Aset lancar ÷ liabilitas jangka pendek. Acuan sehat: > 1,5×.'),
    ratio('quick', 'Rasio Cepat', 'Quick ratio', currentLiab ? quickAssets / currentLiab : 0, currentLiab ? `${(quickAssets / currentLiab).toFixed(2)}×` : 'n/a', '(Aset lancar − persediaan) ÷ liabilitas jangka pendek. Acuan: > 1,0×.'),
    ratio('cash', 'Rasio Kas', 'Cash ratio', currentLiab ? (closingSigned.cash ?? 0) / currentLiab : 0, currentLiab ? `${((closingSigned.cash ?? 0) / currentLiab).toFixed(2)}×` : 'n/a', 'Kas ÷ liabilitas jangka pendek.'),
    ratio('debt_equity', 'Liabilitas terhadap Ekuitas', 'Debt-to-equity', avgEquity ? debt / avgEquity : 0, avgEquity ? `${(debt / avgEquity).toFixed(2)}×` : 'n/a', 'Total liabilitas ÷ ekuitas. Acuan umum: < 2,0×.'),
    ratio('debt_ratio', 'Rasio Utang', 'Debt ratio', avgAssets ? debt / avgAssets : 0, `${((debt / avgAssets) * 100).toFixed(1)}%`, 'Total liabilitas ÷ total aset.'),
    ratio('gross_margin', 'Margin Kotor', 'Gross margin', revenue ? grossProfit / revenue : 0, `${((grossProfit / (revenue || 1)) * 100).toFixed(1)}%`, 'Laba kotor ÷ pendapatan.'),
    ratio('operating_margin', 'Margin Operasional', 'Operating margin', revenue ? ebit / revenue : 0, `${((ebit / (revenue || 1)) * 100).toFixed(1)}%`, 'Laba operasional ÷ pendapatan.'),
    ratio('net_margin', 'Margin Bersih', 'Net margin', revenue ? netProfit / revenue : 0, `${((netProfit / (revenue || 1)) * 100).toFixed(1)}%`, 'Laba bersih ÷ pendapatan.'),
    ratio('roe', 'ROE', 'Return on equity', avgEquity ? netProfit / avgEquity : 0, `${((netProfit / avgEquity) * 100).toFixed(1)}%`, 'Laba bersih ÷ ekuitas.'),
    ratio('roa', 'ROA', 'Return on assets', avgAssets ? netProfit / avgAssets : 0, `${((netProfit / avgAssets) * 100).toFixed(1)}%`, 'Laba bersih ÷ total aset.'),
    ratio('asset_turn', 'Perputaran Aset', 'Asset turnover', avgAssets ? revenue / avgAssets : 0, `${(revenue / avgAssets).toFixed(2)}×`, 'Pendapatan ÷ total aset.'),
    ratio('ar_turn', 'Perputaran Piutang', 'Receivables turnover', closingSigned.receivable ? revenue / closingSigned.receivable : 0, closingSigned.receivable ? `${(revenue / closingSigned.receivable).toFixed(1)}×` : 'n/a', 'Pendapatan ÷ saldo piutang.'),
    ratio('inv_turn', 'Perputaran Persediaan', 'Inventory turnover', closingSigned.inventory ? cogsAmount / closingSigned.inventory : 0, closingSigned.inventory ? `${(cogsAmount / closingSigned.inventory).toFixed(1)}×` : 'n/a', 'HPP ÷ saldo persediaan.'),
    ratio('runway', 'Daya Tahan Kas', 'Cash runway', monthlyBurn ? (closingSigned.cash ?? 0) / monthlyBurn : 0, `${Math.max(0, (closingSigned.cash ?? 0) / Math.max(1, monthlyBurn)).toFixed(1)} bln`, 'Kas ÷ rata-rata beban bulanan.'),
    ratio('working_capital', 'Modal Kerja', 'Working capital', totalCurrentAssets - currentLiab, `${((totalCurrentAssets - currentLiab) / 1e9).toFixed(2)} M`, 'Aset lancar − liabilitas jangka pendek.'),
  ];

  // ---------- KPIs ----------
  const kpis = {
    revenue,
    cogs: cogsAmount,
    grossProfit,
    opex,
    ebitda,
    ebit,
    netProfit,
    totalAssets,
    totalLiabilities,
    totalEquity,
    cash: closingSigned.cash ?? 0,
    receivable: closingSigned.receivable ?? 0,
    inventory: closingSigned.inventory ?? 0,
    payables: totalCurrentLiabilities,
    loan: totalNonCurrentLiabilities,
    cfo,
    cfi,
    cff,
    freeCashFlow: cfo + cfi,
    currentRatio: currentLiab ? totalCurrentAssets / currentLiab : 0,
    netMargin: revenue ? (netProfit / revenue) * 100 : 0,
    grossMargin: revenue ? (grossProfit / revenue) * 100 : 0,
  };

  // ---------- General ledger ----------
  const ledgerCodes = order.filter((code) => code !== 'opening_adjust');
  const ledger: AccountLedger[] = ledgerCodes.map((code) => {
    const entriesForAccount = lines
      .filter((l) => l.account === code)
      .sort((a, b) => a.date.localeCompare(b.date));
    let running = openingSigned[code] ?? 0;
    const ledgerEntries: GeneralLedgerEntry[] = entriesForAccount.map((l) => {
      running += l.debit - l.credit;
      return {
        txId: l.txId,
        date: l.date,
        description: l.description,
        debit: l.debit,
        credit: l.credit,
        balance: running,
        category: l.category,
      };
    });
    return {
      code,
      name: ACCOUNTS[code].name,
      opening: openingSigned[code] ?? 0,
      closing: closingSigned[code] ?? 0,
      entries: ledgerEntries,
    };
  }).filter((a) => a.opening !== 0 || a.entries.length > 0);

  const counts = {
    transactions: periodTxs.length,
    pending: periodTxs.filter((t) => t.status === 'pending').length,
    sources: periodTxs.reduce<Record<string, number>>((acc, t) => {
      acc[t.source] = (acc[t.source] ?? 0) + 1;
      return acc;
    }, {}),
  };

  return {
    period: { start: startDate, end: endDate, months: months.length, outsideCount },
    income: {
      lines: incomeLines,
      revenue,
      cogs: cogsAmount,
      grossProfit,
      opex,
      ebitda,
      depreciation,
      ebit,
      financeCosts,
      pbt,
      taxExpense,
      netProfit,
    },
    balance,
    equity,
    balanceCheck: { assets: totalAssets, liabilities: totalLiabilities, equity: totalEquity, diff, balanced: Math.abs(diff) < 0.5 },
    cashFlow: {
      lines: cashFlowLines,
      cfo,
      cfi,
      cff,
      netChange,
      openingCash,
      closingCash,
      ledgerCash,
      reconciled: Math.abs(closingCash - ledgerCash) < 0.5,
    },
    trial,
    ratios,
    monthly,
    topExpenses,
    revenueBreakdown,
    kpis,
    ledger,
    counts,
  };
}

export function displayCurrency(settings: Settings): string {
  return settings.baseCurrency || 'IDR';
}
