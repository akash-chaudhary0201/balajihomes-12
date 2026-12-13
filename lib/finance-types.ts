export const OPENING_BALANCE = 28000;
export const MONTHLY_MAINTENANCE_CHARGE = 1300;

export const EXPENSE_CATEGORIES = [
  "Electricity & Common Area",
  "Water Supply",
  "Security & Watchman",
  "Cleaning & Housekeeping",
  "Lift Maintenance",
  "Repairs & Plumbing",
  "Garden & Pest Control",
  "Generator & Diesel",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const PAYMENT_MODES = [
  "UPI",
  "Cash",
  "Bank Transfer",
  "Cheque",
] as const;

export type PaymentMode = (typeof PAYMENT_MODES)[number];

export type MaintenanceStatus = "paid" | "pending";

export interface FlatMaintenanceRow {
  flatNumber: string;
  floorNumber: number;
  ownerName: string;
  ownerPhone: string;
  ownerRole: "admin" | "resident";
  month: string;
  amount: number;
  status: MaintenanceStatus;
  paymentMode: PaymentMode;
  paidAt: string | null;
  note: string;
  updatedByName: string | null;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  paymentMode: PaymentMode;
  vendor: string;
  notes: string;
  recordedByName: string;
  createdAt: string;
}

export interface MonthStats {
  month: string;
  collected: number;
  paidCount: number;
  pendingCount: number;
  expectedTotal: number;
  expenseTotal: number;
  expenseCount: number;
  net: number;
}

export interface MonthlyLedgerRow {
  month: string;
  openingBalance: number;
  collected: number;
  paidCount: number;
  expenses: number;
  expenseCount: number;
  net: number;
  closingBalance: number;
}

export interface CategoryTotal {
  category: string;
  amount: number;
  count: number;
}

export interface FinanceSnapshot {
  settings: {
    openingBalance: number;
    monthlyCharge: number;
  };
  ongoingMonth: string;
  selectedMonth: string;
  ongoingStats: MonthStats;
  selectedMonthStats: MonthStats;
  overall: {
    openingBalance: number;
    totalCollected: number;
    totalExpenses: number;
    currentBalance: number;
  };
  flatPayments: FlatMaintenanceRow[];
  expenses: ExpenseRecord[];
  monthlyLedger: MonthlyLedgerRow[];
  categoryTotalsSelectedMonth: CategoryTotal[];
  categoryTotalsAllTime: CategoryTotal[];
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number.parseInt(yearStr, 10);
  const monthIdx = Number.parseInt(monthStr, 10) - 1;
  if (Number.isNaN(year) || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return monthKey;
  }
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, monthIdx, 1));
}
