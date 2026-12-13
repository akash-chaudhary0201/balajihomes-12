"use client";

import { useMemo, useState } from "react";
import {
  EXPENSE_CATEGORIES,
  PAYMENT_MODES,
  formatINR,
  formatMonthLabel,
  type FinanceSnapshot,
  type MaintenanceStatus,
  type PaymentMode,
} from "@/lib/finance-types";
import { AddExpenseModal } from "@/components/AddExpenseModal";

interface FinancePanelProps {
  mode: "maintenance" | "reports";
  finance: FinanceSnapshot;
  canManageFinance: boolean;
  currentUserFlat: string | null;
  onFinanceChange: (finance: FinanceSnapshot) => void;
}

export function FinancePanel({
  mode,
  finance,
  canManageFinance,
  currentUserFlat,
  onFinanceChange,
}: FinancePanelProps) {
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [busyFlat, setBusyFlat] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | MaintenanceStatus>(
    "all"
  );
  const [defaultPaymentMode, setDefaultPaymentMode] =
    useState<PaymentMode>("UPI");
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseMonthFilter, setExpenseMonthFilter] = useState<string>(
    finance.ongoingMonth
  );
  const [expenseCategoryFilter, setExpenseCategoryFilter] =
    useState<string>("all");
  const [expenseSearch, setExpenseSearch] = useState("");
  const [confirmDeleteExpenseId, setConfirmDeleteExpenseId] = useState<
    string | null
  >(null);
  const [busyExpenseId, setBusyExpenseId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ongoingCollectionPct =
    finance.ongoingStats.expectedTotal > 0
      ? Math.min(
          100,
          Math.round(
            (finance.ongoingStats.collected /
              finance.ongoingStats.expectedTotal) *
              100
          )
        )
      : 0;

  async function handleMonthChange(nextMonth: string) {
    if (!nextMonth) return;
    setLoadingMonth(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/finance?month=${encodeURIComponent(nextMonth)}`
      );
      const data = (await res.json()) as {
        finance?: FinanceSnapshot;
        error?: string;
      };
      if (!res.ok || !data.finance) {
        setError(data.error ?? "Failed to load month data.");
        return;
      }
      onFinanceChange(data.finance);
    } catch {
      setError("Network error while changing month.");
    } finally {
      setLoadingMonth(false);
    }
  }

  async function handleToggleFlatPayment(
    flatNumber: string,
    nextStatus: MaintenanceStatus
  ) {
    setBusyFlat(flatNumber);
    setError(null);
    try {
      const res = await fetch("/api/finance/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "single",
          flatNumber,
          month: finance.selectedMonth,
          status: nextStatus,
          paymentMode: defaultPaymentMode,
        }),
      });
      const data = (await res.json()) as {
        finance?: FinanceSnapshot;
        error?: string;
      };
      if (!res.ok || !data.finance) {
        setError(data.error ?? "Failed to update payment status.");
        return;
      }
      onFinanceChange(data.finance);
    } catch {
      setError("Network error while updating maintenance.");
    } finally {
      setBusyFlat(null);
    }
  }

  async function handleMarkAllPaid() {
    setBulkBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/finance/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_all_paid",
          month: finance.selectedMonth,
          paymentMode: defaultPaymentMode,
        }),
      });
      const data = (await res.json()) as {
        finance?: FinanceSnapshot;
        error?: string;
      };
      if (!res.ok || !data.finance) {
        setError(data.error ?? "Failed to mark all flats paid.");
        return;
      }
      onFinanceChange(data.finance);
    } catch {
      setError("Network error while updating maintenance.");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleDeleteExpense(expenseId: string) {
    setBusyExpenseId(expenseId);
    setError(null);
    try {
      const res = await fetch(
        `/api/finance/expenses/${expenseId}?month=${encodeURIComponent(
          finance.selectedMonth
        )}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        finance?: FinanceSnapshot;
        error?: string;
      };
      if (!res.ok || !data.finance) {
        setError(data.error ?? "Failed to delete expense.");
        return;
      }
      setConfirmDeleteExpenseId(null);
      onFinanceChange(data.finance);
    } catch {
      setError("Network error while deleting expense.");
    } finally {
      setBusyExpenseId(null);
    }
  }

  const filteredFlats = useMemo(() => {
    return finance.flatPayments.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      return true;
    });
  }, [finance.flatPayments, statusFilter]);

  const availableExpenseMonths = useMemo(() => {
    const set = new Set<string>([finance.ongoingMonth, finance.selectedMonth]);
    for (const e of finance.expenses) set.add(e.month);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [finance.expenses, finance.ongoingMonth, finance.selectedMonth]);

  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return finance.expenses.filter((exp) => {
      if (expenseMonthFilter !== "all" && exp.month !== expenseMonthFilter) {
        return false;
      }
      if (
        expenseCategoryFilter !== "all" &&
        exp.category !== expenseCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        exp.vendor.toLowerCase().includes(q) ||
        exp.notes.toLowerCase().includes(q)
      );
    });
  }, [
    finance.expenses,
    expenseMonthFilter,
    expenseCategoryFilter,
    expenseSearch,
  ]);

  const filteredExpenseTotal = useMemo(
    () => filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0),
    [filteredExpenses]
  );

  const categoryBreakdown = useMemo(() => {
    const scoped =
      expenseMonthFilter === "all"
        ? finance.expenses
        : finance.expenses.filter((e) => e.month === expenseMonthFilter);
    const map = new Map<string, { amount: number; count: number }>();
    for (const exp of scoped) {
      const entry = map.get(exp.category) ?? { amount: 0, count: 0 };
      entry.amount += exp.amount;
      entry.count += 1;
      map.set(exp.category, entry);
    }
    const total = scoped.reduce((sum, e) => sum + e.amount, 0);
    return {
      total,
      rows: Array.from(map.entries())
        .map(([category, val]) => ({
          category,
          amount: val.amount,
          count: val.count,
          pct: total > 0 ? Math.round((val.amount / total) * 100) : 0,
        }))
        .sort((a, b) => b.amount - a.amount),
    };
  }, [finance.expenses, expenseMonthFilter]);

  return (
    <div className="space-y-6">
      {/* Top Financial KPIs: Opening Balance + Ongoing Month Collected & Expense + Current Balance */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            Opening Balance
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {formatINR(finance.overall.openingBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Monthly charge: {formatINR(finance.settings.monthlyCharge)} / flat
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-emerald-700">
              Collected ({formatMonthLabel(finance.ongoingMonth)})
            </span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              {ongoingCollectionPct}%
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {formatINR(finance.ongoingStats.collected)}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${ongoingCollectionPct}%` }}
            />
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {finance.ongoingStats.paidCount} of 28 flats paid • Target{" "}
            {formatINR(finance.ongoingStats.expectedTotal)}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-rose-700">
            Expenses ({formatMonthLabel(finance.ongoingMonth)})
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {formatINR(finance.ongoingStats.expenseTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {finance.ongoingStats.expenseCount} expense{" "}
            {finance.ongoingStats.expenseCount === 1 ? "entry" : "entries"} this
            month
          </div>
          <div className="mt-1 text-xs font-medium text-slate-700">
            Ongoing net:{" "}
            <span
              className={
                finance.ongoingStats.net >= 0
                  ? "text-emerald-700"
                  : "text-rose-700"
              }
            >
              {finance.ongoingStats.net >= 0 ? "+" : ""}
              {formatINR(finance.ongoingStats.net)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
          <div className="text-xs font-semibold text-indigo-700">
            Current Building Fund
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {formatINR(finance.overall.currentBalance)}
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            {formatINR(finance.overall.openingBalance)} +{" "}
            {formatINR(finance.overall.totalCollected)} −{" "}
            {formatINR(finance.overall.totalExpenses)}
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {mode === "maintenance" ? (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    Monthly Maintenance —{" "}
                    {formatMonthLabel(finance.selectedMonth)}
                  </h2>
                  {finance.selectedMonth === finance.ongoingMonth && (
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                      Ongoing Month
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatINR(finance.settings.monthlyCharge)} per flat •{" "}
                  {finance.selectedMonthStats.paidCount}/28 paid (
                  {formatINR(finance.selectedMonthStats.collected)}) •{" "}
                  {finance.selectedMonthStats.pendingCount} pending (
                  {formatINR(
                    finance.selectedMonthStats.pendingCount *
                      finance.settings.monthlyCharge
                  )}
                  )
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="maintenance-month"
                    className="text-xs font-medium text-slate-600 shrink-0"
                  >
                    Month:
                  </label>
                  <input
                    id="maintenance-month"
                    type="month"
                    value={finance.selectedMonth}
                    disabled={loadingMonth}
                    onChange={(e) => handleMonthChange(e.target.value)}
                    className="flex-1 sm:flex-none rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  {finance.selectedMonth !== finance.ongoingMonth && (
                    <button
                      type="button"
                      onClick={() => handleMonthChange(finance.ongoingMonth)}
                      className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 sm:py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Ongoing
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(
                        e.target.value as "all" | MaintenanceStatus
                      )
                    }
                    aria-label="Filter flat payment status"
                    className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="all">All 28 Flats</option>
                    <option value="paid">
                      Paid ({finance.selectedMonthStats.paidCount})
                    </option>
                    <option value="pending">
                      Pending ({finance.selectedMonthStats.pendingCount})
                    </option>
                  </select>

                  {canManageFinance && (
                    <select
                      value={defaultPaymentMode}
                      onChange={(e) =>
                        setDefaultPaymentMode(e.target.value as PaymentMode)
                      }
                      aria-label="Payment mode for updates"
                      className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          Mode: {m}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {canManageFinance &&
                  finance.selectedMonthStats.pendingCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleMarkAllPaid}
                      className="w-full sm:w-auto rounded-xl bg-emerald-600 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {bulkBusy ? "Updating..." : "Mark All Paid"}
                    </button>
                  )}
              </div>
            </div>
          </div>

          {/* Mobile Maintenance Card List (< md) */}
          <div className="divide-y divide-slate-100 md:hidden">
            {filteredFlats.map((row) => {
              const isMine = currentUserFlat === row.flatNumber;
              const isBusy = busyFlat === row.flatNumber;

              return (
                <div
                  key={row.flatNumber}
                  className={`p-4 space-y-2.5 ${
                    isMine ? "bg-indigo-50/30" : "bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800">
                        Flat {row.flatNumber} • F{row.floorNumber}
                      </span>
                      {isMine && (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          Your Flat
                        </span>
                      )}
                    </div>
                    {row.status === "paid" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Paid
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        Pending
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {row.ownerName}
                      </div>
                      <div className="text-xs font-mono text-slate-500">
                        {row.ownerPhone}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-sm font-bold text-slate-900">
                        {formatINR(row.amount)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {row.status === "paid"
                          ? `${row.paymentMode}${
                              row.paidAt
                                ? ` • ${new Date(row.paidAt).toLocaleDateString(
                                    "en-IN",
                                    { day: "2-digit", month: "short" }
                                  )}`
                                : ""
                            }`
                          : "Not received"}
                      </div>
                    </div>
                  </div>

                  {canManageFinance && (
                    <div className="pt-1 flex justify-end">
                      {row.status === "paid" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleToggleFlatPayment(row.flatNumber, "pending")
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {isBusy ? "Saving..." : "Mark Pending"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleToggleFlatPayment(row.flatNumber, "paid")
                          }
                          className="w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {isBusy
                            ? "Saving..."
                            : `Mark Paid (${defaultPaymentMode})`}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Maintenance Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Flat No.</th>
                  <th className="px-5 py-3">Flat Owner</th>
                  <th className="px-5 py-3">Charge</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Mode & Date</th>
                  <th className="px-5 py-3 text-right">
                    {canManageFinance ? "Admin Control" : "Updated By"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFlats.map((row) => {
                  const isMine = currentUserFlat === row.flatNumber;
                  const isBusy = busyFlat === row.flatNumber;

                  return (
                    <tr
                      key={row.flatNumber}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        isMine ? "bg-indigo-50/30" : "bg-white"
                      }`}
                    >
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800">
                            Flat {row.flatNumber}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            F{row.floorNumber}
                          </span>
                          {isMine && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Your Flat
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-3">
                        <div className="font-semibold text-slate-900">
                          {row.ownerName}
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          {row.ownerPhone}
                        </div>
                      </td>

                      <td className="px-5 py-3 whitespace-nowrap font-mono text-sm font-semibold text-slate-800">
                        {formatINR(row.amount)}
                      </td>

                      <td className="px-5 py-3 whitespace-nowrap">
                        {row.status === "paid" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Paid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Pending
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3 whitespace-nowrap text-xs text-slate-600">
                        {row.status === "paid" ? (
                          <div>
                            <span className="font-medium text-slate-800">
                              {row.paymentMode}
                            </span>
                            {row.paidAt && (
                              <span className="ml-1.5 text-slate-500">
                                •{" "}
                                {new Date(row.paidAt).toLocaleDateString(
                                  "en-IN",
                                  {
                                    day: "2-digit",
                                    month: "short",
                                  }
                                )}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Not received</span>
                        )}
                      </td>

                      <td className="px-5 py-3 whitespace-nowrap text-right">
                        {canManageFinance ? (
                          row.status === "paid" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleToggleFlatPayment(
                                  row.flatNumber,
                                  "pending"
                                )
                              }
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                            >
                              {isBusy ? "Saving..." : "Mark Pending"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleToggleFlatPayment(row.flatNumber, "paid")
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {isBusy ? "Saving..." : "Mark Paid"}
                            </button>
                          )
                        ) : (
                          <span className="text-xs text-slate-500">
                            {row.updatedByName ?? "Admin"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* Expenses & Financial Reports View (visible to all users; Admin can add/delete expenses) */
        <div className="space-y-6">
          {/* Category Breakdown + Monthly Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Expense Breakdown by Type
                  </h2>
                  <p className="text-xs text-slate-500">
                    {expenseMonthFilter === "all"
                      ? "All recorded months"
                      : formatMonthLabel(expenseMonthFilter)}{" "}
                    • Total {formatINR(categoryBreakdown.total)}
                  </p>
                </div>
                {canManageFinance && (
                  <button
                    type="button"
                    onClick={() => setShowAddExpense(true)}
                    className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
                  >
                    + Add Expense
                  </button>
                )}
              </div>

              {categoryBreakdown.rows.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                  No expenses recorded for this period yet.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {categoryBreakdown.rows.map((item) => (
                    <div key={item.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">
                          {item.category} ({item.count})
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatINR(item.amount)} ({item.pct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="border-b border-slate-200 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-slate-900">
                  Monthly Fund Statement (Opening {formatINR(finance.overall.openingBalance)})
                </h2>
                <p className="text-xs text-slate-500">
                  Month-by-month summary of maintenance collected, expenses, and
                  closing building balance.
                </p>
              </div>

              {/* Mobile Monthly Statement Cards (< md) */}
              <div className="divide-y divide-slate-100 md:hidden">
                {finance.monthlyLedger.map((row) => (
                  <div key={row.month} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-slate-900">
                        {formatMonthLabel(row.month)}
                        {row.month === finance.ongoingMonth && (
                          <span className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                            Ongoing
                          </span>
                        )}
                      </div>
                      <div className="font-mono font-bold text-slate-900">
                        Closing: {formatINR(row.closingBalance)}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-slate-600">
                      <div>
                        Opening:{" "}
                        <span className="font-mono text-slate-800">
                          {formatINR(row.openingBalance)}
                        </span>
                      </div>
                      <div>
                        Net:{" "}
                        <span
                          className={`font-mono font-semibold ${
                            row.net >= 0 ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {row.net >= 0 ? "+" : ""}
                          {formatINR(row.net)}
                        </span>
                      </div>
                      <div>
                        Collected:{" "}
                        <span className="font-mono font-semibold text-emerald-700">
                          +{formatINR(row.collected)} ({row.paidCount}/28)
                        </span>
                      </div>
                      <div>
                        Expenses:{" "}
                        <span className="font-mono font-semibold text-rose-700">
                          −{formatINR(row.expenses)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Month</th>
                      <th className="px-4 py-3">Opening</th>
                      <th className="px-4 py-3">Collected</th>
                      <th className="px-4 py-3">Expenses</th>
                      <th className="px-4 py-3">Net</th>
                      <th className="px-4 py-3 text-right">Closing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {finance.monthlyLedger.map((row) => (
                      <tr key={row.month} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {formatMonthLabel(row.month)}
                          {row.month === finance.ongoingMonth && (
                            <span className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Ongoing
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          {formatINR(row.openingBalance)}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                          +{formatINR(row.collected)}{" "}
                          <span className="font-sans text-[10px] font-normal text-slate-500">
                            ({row.paidCount}/28)
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-rose-700 whitespace-nowrap">
                          −{formatINR(row.expenses)}
                        </td>
                        <td
                          className={`px-4 py-3 font-mono font-semibold whitespace-nowrap ${
                            row.net >= 0 ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {row.net >= 0 ? "+" : ""}
                          {formatINR(row.net)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {formatINR(row.closingBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Full Expense Ledger */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 p-4 sm:p-5">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Building Expense Ledger
                  </h2>
                  <p className="text-xs text-slate-500">
                    Showing {filteredExpenses.length} expenses totaling{" "}
                    <strong className="text-slate-800">
                      {formatINR(filteredExpenseTotal)}
                    </strong>
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
                  <input
                    type="search"
                    value={expenseSearch}
                    onChange={(e) => setExpenseSearch(e.target.value)}
                    placeholder="Search description, vendor..."
                    className="w-full sm:w-52 rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />

                  <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
                    <select
                      value={expenseMonthFilter}
                      onChange={(e) => setExpenseMonthFilter(e.target.value)}
                      aria-label="Filter expenses by month"
                      className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="all">All Months</option>
                      {availableExpenseMonths.map((m) => (
                        <option key={m} value={m}>
                          {formatMonthLabel(m)}
                          {m === finance.ongoingMonth ? " (Ongoing)" : ""}
                        </option>
                      ))}
                    </select>

                    <select
                      value={expenseCategoryFilter}
                      onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                      aria-label="Filter expenses by category"
                      className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="all">All Categories</option>
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  {canManageFinance && (
                    <button
                      type="button"
                      onClick={() => setShowAddExpense(true)}
                      className="w-full sm:w-auto rounded-xl bg-indigo-600 px-3.5 py-2 sm:py-1.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
                    >
                      + Add Expense
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Mobile Expense Ledger Cards (< md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredExpenses.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  No expenses recorded for this filter yet.
                </div>
              ) : (
                filteredExpenses.map((exp) => {
                  const isBusy = busyExpenseId === exp.id;
                  return (
                    <div key={exp.id} className="p-4 space-y-2.5 bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                          {exp.category}
                        </span>
                        <span className="font-mono text-sm font-bold text-rose-700">
                          {formatINR(exp.amount)}
                        </span>
                      </div>

                      <div>
                        <div className="font-semibold text-slate-900">
                          {exp.title}
                        </div>
                        {(exp.vendor || exp.notes) && (
                          <div className="mt-0.5 text-xs text-slate-500">
                            {[exp.vendor, exp.notes]
                              .filter(Boolean)
                              .join(" • ")}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono">{exp.date}</span>
                        <span>
                          {exp.paymentMode} • By {exp.recordedByName}
                        </span>
                      </div>

                      {canManageFinance && (
                        <div className="pt-1 flex justify-end">
                          {confirmDeleteExpenseId === exp.id ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteExpense(exp.id)}
                                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteExpenseId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteExpenseId(exp.id)}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Expense Ledger Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Description</th>
                    <th className="px-5 py-3">Mode</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Added By</th>
                    {canManageFinance && (
                      <th className="px-5 py-3 text-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpenses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManageFinance ? 7 : 6}
                        className="px-5 py-10 text-center text-sm text-slate-500"
                      >
                        No expenses recorded for this filter yet.
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((exp) => {
                      const isBusy = busyExpenseId === exp.id;
                      return (
                        <tr
                          key={exp.id}
                          className="bg-white transition-colors hover:bg-slate-50/80"
                        >
                          <td className="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-slate-700">
                            {exp.date}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                              {exp.category}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="font-semibold text-slate-900">
                              {exp.title}
                            </div>
                            {(exp.vendor || exp.notes) && (
                              <div className="text-xs text-slate-500">
                                {[exp.vendor, exp.notes]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap text-xs text-slate-600">
                            {exp.paymentMode}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap font-mono font-bold text-rose-700">
                            {formatINR(exp.amount)}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap text-xs text-slate-600">
                            {exp.recordedByName}
                          </td>
                          {canManageFinance && (
                            <td className="px-5 py-3.5 whitespace-nowrap text-right">
                              {confirmDeleteExpenseId === exp.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteExpense(exp.id)}
                                    className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setConfirmDeleteExpenseId(null)
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmDeleteExpenseId(exp.id)
                                  }
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {showAddExpense && canManageFinance && (
        <AddExpenseModal
          selectedMonth={finance.selectedMonth}
          onClose={() => setShowAddExpense(false)}
          onCreated={(updatedFinance) => {
            setExpenseMonthFilter(updatedFinance.selectedMonth);
            onFinanceChange(updatedFinance);
          }}
        />
      )}
    </div>
  );
}
