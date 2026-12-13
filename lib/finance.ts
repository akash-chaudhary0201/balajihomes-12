import "server-only";
import { ObjectId, type Collection } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { FLAT_NUMBERS, TOTAL_FLATS, getFloorFromFlat } from "@/lib/demo-credentials";
import { listUsers } from "@/lib/users";
import {
  MONTHLY_MAINTENANCE_CHARGE,
  OPENING_BALANCE,
  type CategoryTotal,
  type ExpenseRecord,
  type FinanceSnapshot,
  type FlatMaintenanceRow,
  type MaintenanceStatus,
  type MonthStats,
  type MonthlyLedgerRow,
  type PaymentMode,
} from "@/lib/finance-types";

interface FinanceSettingsDoc {
  _id: string;
  openingBalance: number;
  monthlyCharge: number;
  updatedAt: Date;
}

interface MaintenancePaymentDoc {
  _id?: ObjectId;
  flatNumber: string;
  month: string; // YYYY-MM
  amount: number;
  status: MaintenanceStatus;
  paymentMode: PaymentMode;
  paidAt: Date | null;
  note: string;
  updatedById: string;
  updatedByName: string;
  updatedAt: Date;
}

interface ExpenseDoc {
  _id?: ObjectId;
  title: string;
  category: string;
  amount: number;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  paymentMode: PaymentMode;
  vendor: string;
  notes: string;
  recordedById: string;
  recordedByName: string;
  createdAt: Date;
}

const SETTINGS_COLLECTION = "finance_settings";
const MAINTENANCE_COLLECTION = "maintenance_payments";
const EXPENSES_COLLECTION = "expenses";
const SETTINGS_DOC_ID = "building_config";

let setupPromise: Promise<void> | null = null;

export function getOngoingMonthKey(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "12";
  return `${year}-${month}`;
}

export function getTodayDateKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isValidMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isValidDateKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value);
}

async function getCollections(): Promise<{
  settingsCol: Collection<FinanceSettingsDoc>;
  maintenanceCol: Collection<MaintenancePaymentDoc>;
  expensesCol: Collection<ExpenseDoc>;
}> {
  const db = await getDb();
  return {
    settingsCol: db.collection<FinanceSettingsDoc>(SETTINGS_COLLECTION),
    maintenanceCol: db.collection<MaintenancePaymentDoc>(MAINTENANCE_COLLECTION),
    expensesCol: db.collection<ExpenseDoc>(EXPENSES_COLLECTION),
  };
}

export async function ensureFinanceSetup(): Promise<void> {
  if (!setupPromise) {
    setupPromise = (async () => {
      const { settingsCol, maintenanceCol, expensesCol } =
        await getCollections();

      await Promise.all([
        maintenanceCol.createIndex({ flatNumber: 1, month: 1 }, { unique: true }),
        maintenanceCol.createIndex({ month: 1 }),
        expensesCol.createIndex({ date: -1 }),
        expensesCol.createIndex({ month: 1 }),
      ]);

      const existing = await settingsCol.findOne({ _id: SETTINGS_DOC_ID });
      if (!existing) {
        await settingsCol.insertOne({
          _id: SETTINGS_DOC_ID,
          openingBalance: OPENING_BALANCE,
          monthlyCharge: MONTHLY_MAINTENANCE_CHARGE,
          updatedAt: new Date(),
        });
      }
    })().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }

  return setupPromise;
}

function toExpenseRecord(doc: ExpenseDoc): ExpenseRecord {
  return {
    id: doc._id ? doc._id.toString() : "",
    title: doc.title,
    category: doc.category,
    amount: doc.amount,
    date: doc.date,
    month: doc.month,
    paymentMode: doc.paymentMode,
    vendor: doc.vendor,
    notes: doc.notes,
    recordedByName: doc.recordedByName,
    createdAt: doc.createdAt.toISOString(),
  };
}

function computeMonthStats(
  month: string,
  monthlyCharge: number,
  payments: MaintenancePaymentDoc[],
  expenses: ExpenseDoc[]
): MonthStats {
  const paidForMonth = payments.filter(
    (p) => p.month === month && p.status === "paid"
  );
  const collected = paidForMonth.reduce((sum, p) => sum + p.amount, 0);
  const expensesForMonth = expenses.filter((e) => e.month === month);
  const expenseTotal = expensesForMonth.reduce((sum, e) => sum + e.amount, 0);

  return {
    month,
    collected,
    paidCount: paidForMonth.length,
    pendingCount: Math.max(0, TOTAL_FLATS - paidForMonth.length),
    expectedTotal: TOTAL_FLATS * monthlyCharge,
    expenseTotal,
    expenseCount: expensesForMonth.length,
    net: collected - expenseTotal,
  };
}

function computeCategoryTotals(expenses: ExpenseDoc[]): CategoryTotal[] {
  const map = new Map<string, { amount: number; count: number }>();
  for (const exp of expenses) {
    const entry = map.get(exp.category) ?? { amount: 0, count: 0 };
    entry.amount += exp.amount;
    entry.count += 1;
    map.set(exp.category, entry);
  }
  return Array.from(map.entries())
    .map(([category, val]) => ({
      category,
      amount: val.amount,
      count: val.count,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export async function getFinanceSnapshot(
  requestedMonth?: string
): Promise<FinanceSnapshot> {
  await ensureFinanceSetup();

  const ongoingMonth = getOngoingMonthKey();
  const selectedMonth =
    requestedMonth && isValidMonthKey(requestedMonth)
      ? requestedMonth
      : ongoingMonth;

  const [{ settingsCol, maintenanceCol, expensesCol }, users] =
    await Promise.all([getCollections(), listUsers()]);

  const [settingsDoc, allPayments, allExpenses] = await Promise.all([
    settingsCol.findOne({ _id: SETTINGS_DOC_ID }),
    maintenanceCol.find({}).toArray(),
    expensesCol.find({}).sort({ date: -1, createdAt: -1 }).toArray(),
  ]);

  const openingBalance = settingsDoc?.openingBalance ?? OPENING_BALANCE;
  const monthlyCharge =
    settingsDoc?.monthlyCharge ?? MONTHLY_MAINTENANCE_CHARGE;

  // Map primary user per flat (prefer admin/active owner first)
  const flatOwnerMap = new Map<
    string,
    { name: string; phone: string; role: "admin" | "resident" }
  >();
  for (const user of users) {
    if (!user.flatNumber) continue;
    const existing = flatOwnerMap.get(user.flatNumber);
    if (!existing || user.role === "admin") {
      flatOwnerMap.set(user.flatNumber, {
        name: user.name,
        phone: user.phone,
        role: user.role === "admin" ? "admin" : "resident",
      });
    }
  }

  const selectedMonthPaymentMap = new Map<string, MaintenancePaymentDoc>();
  for (const payment of allPayments) {
    if (payment.month === selectedMonth) {
      selectedMonthPaymentMap.set(payment.flatNumber, payment);
    }
  }

  const flatPayments: FlatMaintenanceRow[] = FLAT_NUMBERS.map((flatNumber) => {
    const owner = flatOwnerMap.get(flatNumber);
    const payment = selectedMonthPaymentMap.get(flatNumber);
    return {
      flatNumber,
      floorNumber: getFloorFromFlat(flatNumber) ?? 1,
      ownerName: owner?.name ?? `Flat ${flatNumber}`,
      ownerPhone: owner?.phone ?? "—",
      ownerRole: owner?.role ?? "resident",
      month: selectedMonth,
      amount: payment?.amount ?? monthlyCharge,
      status: payment?.status ?? "pending",
      paymentMode: payment?.paymentMode ?? "UPI",
      paidAt: payment?.paidAt ? payment.paidAt.toISOString() : null,
      note: payment?.note ?? "",
      updatedByName: payment?.updatedByName ?? null,
    };
  });

  const ongoingStats = computeMonthStats(
    ongoingMonth,
    monthlyCharge,
    allPayments,
    allExpenses
  );
  const selectedMonthStats = computeMonthStats(
    selectedMonth,
    monthlyCharge,
    allPayments,
    allExpenses
  );

  const totalCollected = allPayments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + p.amount, 0);
  const totalExpenses = allExpenses.reduce((sum, e) => sum + e.amount, 0);
  const currentBalance = openingBalance + totalCollected - totalExpenses;

  // Chronological monthly ledger across all active months + ongoingMonth + selectedMonth
  const monthSet = new Set<string>([ongoingMonth, selectedMonth]);
  for (const p of allPayments) monthSet.add(p.month);
  for (const e of allExpenses) monthSet.add(e.month);

  const sortedMonthsAsc = Array.from(monthSet).sort((a, b) =>
    a.localeCompare(b)
  );

  let runningBalance = openingBalance;
  const monthlyLedgerAsc: MonthlyLedgerRow[] = sortedMonthsAsc.map((m) => {
    const stats = computeMonthStats(m, monthlyCharge, allPayments, allExpenses);
    const rowOpening = runningBalance;
    const rowClosing = rowOpening + stats.collected - stats.expenseTotal;
    runningBalance = rowClosing;

    return {
      month: m,
      openingBalance: rowOpening,
      collected: stats.collected,
      paidCount: stats.paidCount,
      expenses: stats.expenseTotal,
      expenseCount: stats.expenseCount,
      net: stats.net,
      closingBalance: rowClosing,
    };
  });

  return {
    settings: {
      openingBalance,
      monthlyCharge,
    },
    ongoingMonth,
    selectedMonth,
    ongoingStats,
    selectedMonthStats,
    overall: {
      openingBalance,
      totalCollected,
      totalExpenses,
      currentBalance,
    },
    flatPayments,
    expenses: allExpenses.map(toExpenseRecord),
    monthlyLedger: monthlyLedgerAsc.reverse(),
    categoryTotalsSelectedMonth: computeCategoryTotals(
      allExpenses.filter((e) => e.month === selectedMonth)
    ),
    categoryTotalsAllTime: computeCategoryTotals(allExpenses),
  };
}

export async function setFlatMaintenanceStatus(input: {
  flatNumber: string;
  month: string;
  status: MaintenanceStatus;
  paymentMode?: PaymentMode;
  note?: string;
  actorId: string;
  actorName: string;
}): Promise<void> {
  await ensureFinanceSetup();

  if (!FLAT_NUMBERS.includes(input.flatNumber)) {
    throw new Error("Invalid flat number.");
  }
  if (!isValidMonthKey(input.month)) {
    throw new Error("Invalid month format (expected YYYY-MM).");
  }

  const { settingsCol, maintenanceCol } = await getCollections();
  const settings = await settingsCol.findOne({ _id: SETTINGS_DOC_ID });
  const amount = settings?.monthlyCharge ?? MONTHLY_MAINTENANCE_CHARGE;
  const now = new Date();

  await maintenanceCol.updateOne(
    { flatNumber: input.flatNumber, month: input.month },
    {
      $set: {
        flatNumber: input.flatNumber,
        month: input.month,
        amount,
        status: input.status,
        paymentMode: input.paymentMode ?? "UPI",
        paidAt: input.status === "paid" ? now : null,
        note: (input.note ?? "").trim(),
        updatedById: input.actorId,
        updatedByName: input.actorName,
        updatedAt: now,
      },
    },
    { upsert: true }
  );
}

export async function markAllFlatsPaidForMonth(input: {
  month: string;
  paymentMode?: PaymentMode;
  actorId: string;
  actorName: string;
}): Promise<void> {
  await ensureFinanceSetup();
  if (!isValidMonthKey(input.month)) {
    throw new Error("Invalid month format (expected YYYY-MM).");
  }

  const { settingsCol, maintenanceCol } = await getCollections();
  const settings = await settingsCol.findOne({ _id: SETTINGS_DOC_ID });
  const amount = settings?.monthlyCharge ?? MONTHLY_MAINTENANCE_CHARGE;
  const now = new Date();

  const existingPaid = new Set(
    (
      await maintenanceCol
        .find({ month: input.month, status: "paid" })
        .toArray()
    ).map((d) => d.flatNumber)
  );

  const pendingFlats = FLAT_NUMBERS.filter((f) => !existingPaid.has(f));
  if (pendingFlats.length === 0) return;

  await maintenanceCol.bulkWrite(
    pendingFlats.map((flatNumber) => ({
      updateOne: {
        filter: { flatNumber, month: input.month },
        update: {
          $set: {
            flatNumber,
            month: input.month,
            amount,
            status: "paid",
            paymentMode: input.paymentMode ?? "UPI",
            paidAt: now,
            note: "Bulk marked paid",
            updatedById: input.actorId,
            updatedByName: input.actorName,
            updatedAt: now,
          },
        },
        upsert: true,
      },
    }))
  );
}

export async function addExpense(input: {
  title: string;
  category: string;
  amount: number;
  date: string;
  paymentMode?: PaymentMode;
  vendor?: string;
  notes?: string;
  actorId: string;
  actorName: string;
}): Promise<ExpenseRecord> {
  await ensureFinanceSetup();

  const title = input.title.trim();
  const category = input.category.trim();
  const date = input.date.trim();
  const amount = Number(input.amount);

  if (!title) {
    throw new Error("Expense description/title is required.");
  }
  if (!category) {
    throw new Error("Expense category is required.");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount must be greater than zero.");
  }
  if (!isValidDateKey(date)) {
    throw new Error("Valid expense date (YYYY-MM-DD) is required.");
  }

  const month = date.slice(0, 7);
  const { expensesCol } = await getCollections();
  const now = new Date();

  const doc: ExpenseDoc = {
    title,
    category,
    amount: Math.round(amount),
    date,
    month,
    paymentMode: input.paymentMode ?? "UPI",
    vendor: (input.vendor ?? "").trim(),
    notes: (input.notes ?? "").trim(),
    recordedById: input.actorId,
    recordedByName: input.actorName,
    createdAt: now,
  };

  const result = await expensesCol.insertOne(doc);
  return toExpenseRecord({ ...doc, _id: result.insertedId });
}

export async function deleteExpense(id: string): Promise<void> {
  if (!ObjectId.isValid(id)) {
    throw new Error("Invalid expense ID.");
  }
  await ensureFinanceSetup();
  const { expensesCol } = await getCollections();
  const result = await expensesCol.deleteOne({ _id: new ObjectId(id) });
  if (result.deletedCount === 0) {
    throw new Error("Expense not found.");
  }
}
