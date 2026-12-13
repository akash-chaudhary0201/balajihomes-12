"use client";

import { useMemo, useState } from "react";
import {
  FLAT_NUMBERS,
  FLOORS,
  getFloorFromFlat,
  ROLE_LABELS,
  TOTAL_FLATS,
  TOTAL_FLOORS,
  type PublicUser,
  type UserRole,
  type UserStatus,
} from "@/lib/demo-credentials";
import type { FinanceSnapshot } from "@/lib/finance-types";
import type { VisitorRecord } from "@/lib/visitor-types";
import type { FlatProfile } from "@/lib/flat-profile-types";
import { RoleBadge, StatusBadge } from "@/components/RoleBadge";
import { CreateUserModal } from "@/components/CreateUserModal";
import { EditUserModal } from "@/components/EditUserModal";
import { FinancePanel } from "@/components/FinancePanel";
import { VisitorPanel } from "@/components/VisitorPanel";
import { FlatDetailsPanel } from "@/components/FlatDetailsPanel";

type PortalTab = "maintenance" | "reports" | "visitors" | "family" | "users";

interface PortalDashboardProps {
  currentUser: PublicUser;
  users: PublicUser[];
  finance: FinanceSnapshot | null;
  visitors: VisitorRecord[];
  flatProfiles: FlatProfile[];
  onCurrentUserChange: (user: PublicUser) => void;
  onUsersChange: (users: PublicUser[]) => void;
  onFinanceChange: (finance: FinanceSnapshot | null) => void;
  onVisitorsChange: (visitors: VisitorRecord[]) => void;
  onFlatProfilesChange: (profiles: FlatProfile[]) => void;
  onLogout: () => Promise<void>;
}

export function PortalDashboard({
  currentUser,
  users,
  finance,
  visitors,
  flatProfiles,
  onCurrentUserChange,
  onUsersChange,
  onFinanceChange,
  onVisitorsChange,
  onFlatProfilesChange,
  onLogout,
}: PortalDashboardProps) {
  const isGuard = currentUser.role === "guard";
  const isSuperAdmin = currentUser.role === "super_admin";
  const canEditFlatOwners = isSuperAdmin || currentUser.role === "admin";
  const canManageFinance = isSuperAdmin || currentUser.role === "admin";

  const [activeTab, setActiveTab] = useState<PortalTab>(
    isGuard ? "visitors" : "maintenance"
  );
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | UserStatus>("all");
  const [selectedFlat, setSelectedFlat] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  async function refreshFinance() {
    if (isGuard) return;
    try {
      const [finRes, profRes] = await Promise.all([
        finance
          ? fetch(
              `/api/finance?month=${encodeURIComponent(finance.selectedMonth)}`
            )
          : Promise.resolve(null),
        fetch("/api/flat-profiles"),
      ]);
      if (finRes && finRes.ok) {
        const data = (await finRes.json()) as { finance?: FinanceSnapshot };
        if (data.finance) onFinanceChange(data.finance);
      }
      if (profRes.ok) {
        const profData = (await profRes.json()) as { profiles?: FlatProfile[] };
        if (profData.profiles) onFlatProfilesChange(profData.profiles);
      }
    } catch {
      // Non-blocking refresh
    }
  }

  const stats = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === "active");
    const adminUser = users.find((u) => u.role === "admin");
    const occupiedFlats = new Set(
      users
        .filter((u) => u.flatNumber && u.status === "active")
        .map((u) => u.flatNumber)
    );
    return {
      totalUsers: users.length,
      activeCount: activeUsers.length,
      occupiedFlatCount: occupiedFlats.size,
      adminUser,
    };
  }, [users]);

  const flatStatusMap = useMemo(() => {
    const map = new Map<
      string,
      { users: PublicUser[]; hasAdmin: boolean; hasActive: boolean }
    >();
    for (const flat of FLAT_NUMBERS) {
      map.set(flat, { users: [], hasAdmin: false, hasActive: false });
    }
    for (const user of users) {
      if (!user.flatNumber) continue;
      const entry = map.get(user.flatNumber);
      if (!entry) continue;
      entry.users.push(user);
      if (user.role === "admin") entry.hasAdmin = true;
      if (user.status === "active") entry.hasActive = true;
    }
    return map;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((user) => {
      if (selectedFlat && user.flatNumber !== selectedFlat) return false;
      if (roleFilter !== "all" && user.role !== roleFilter) return false;
      if (statusFilter !== "all" && user.status !== statusFilter) return false;

      if (!q) return true;
      const floorNo = getFloorFromFlat(user.flatNumber);
      const flatText = user.flatNumber
        ? `flat ${user.flatNumber} floor ${floorNo ?? ""}`.toLowerCase()
        : user.role === "guard"
          ? "main gate security guard"
          : "hq building office";
      return (
        user.name.toLowerCase().includes(q) ||
        user.phone.toLowerCase().includes(q) ||
        flatText.includes(q) ||
        ROLE_LABELS[user.role].toLowerCase().includes(q)
      );
    });
  }, [users, selectedFlat, roleFilter, statusFilter, search]);

  async function handleToggleStatus(user: PublicUser) {
    setBusyUserId(user.id);
    setActionError(null);
    const nextStatus: UserStatus =
      user.status === "active" ? "inactive" : "active";

    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as {
        users?: PublicUser[];
        error?: string;
      };
      if (!res.ok || !data.users) {
        setActionError(data.error ?? "Failed to update user status.");
        return;
      }
      onUsersChange(data.users);
      void refreshFinance();
    } catch {
      setActionError("Network error while updating user.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRoleSwitch(user: PublicUser) {
    if (user.role === "super_admin") return;
    setBusyUserId(user.id);
    setActionError(null);
    const nextRole = user.role === "admin" ? "resident" : "admin";

    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = (await res.json()) as {
        users?: PublicUser[];
        error?: string;
      };
      if (!res.ok || !data.users) {
        setActionError(data.error ?? "Failed to change role.");
        return;
      }
      onUsersChange(data.users);
      void refreshFinance();
    } catch {
      setActionError("Network error while changing role.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleDelete(userId: string) {
    setBusyUserId(userId);
    setActionError(null);

    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        users?: PublicUser[];
        error?: string;
      };
      if (!res.ok || !data.users) {
        setActionError(data.error ?? "Failed to delete user.");
        return;
      }
      setConfirmDeleteId(null);
      onUsersChange(data.users);
      void refreshFinance();
    } catch {
      setActionError("Network error while deleting user.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleSignOut() {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-3 sm:px-6 sm:py-3.5 md:flex-row md:items-center md:justify-between md:gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-xs sm:text-sm font-bold text-white shadow-sm">
                BH12
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    BH12 Apartment Portal
                  </h1>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-medium text-slate-600 whitespace-nowrap">
                    {TOTAL_FLOORS}F • {TOTAL_FLATS} Flats
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                  Resident & Building Management
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={loggingOut}
              className="md:hidden shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {loggingOut ? "..." : "Sign Out"}
            </button>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-3">
            <div className="w-full md:w-auto flex items-center justify-between md:justify-end gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
              <div className="text-left md:text-right min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {currentUser.name}
                </div>
                <div className="text-[11px] font-mono text-slate-500 truncate">
                  {currentUser.flatNumber
                    ? `Flat ${currentUser.flatNumber}`
                    : isGuard
                      ? "Main Gate (Security)"
                      : "Outside 28 Flats (HQ)"}{" "}
                  • {currentUser.phone}
                </div>
              </div>
              <div className="shrink-0">
                <RoleBadge role={currentUser.role} />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={loggingOut}
              className="hidden md:inline-flex shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              {loggingOut ? "Signing out..." : "Sign Out"}
            </button>
          </div>
        </div>

        {/* Section Navigation Tabs */}
        <div className="border-t border-slate-100 bg-slate-50/70">
          <div className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-3 py-2 sm:px-6">
            {(isGuard
              ? ([
                  {
                    id: "visitors",
                    label: "Visitor Management",
                  },
                  {
                    id: "users",
                    label: "28-Flat Directory",
                  },
                ] as const)
              : ([
                  {
                    id: "maintenance",
                    label: "Maintenance (₹1,300)",
                  },
                  {
                    id: "reports",
                    label: "Expenses & Reports",
                  },
                  {
                    id: "visitors",
                    label: isSuperAdmin ? "Visitors (All)" : "My Visitors",
                  },
                  {
                    id: "family",
                    label:
                      currentUser.role === "resident"
                        ? "My Family & Vehicles"
                        : "Family Tree & Vehicles",
                  },
                  {
                    id: "users",
                    label: "Users & 28 Flats",
                  },
                ] as const)
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`whitespace-nowrap rounded-xl px-3 sm:px-4 py-2 text-xs font-semibold transition-all ${
                    active
                      ? "bg-white text-indigo-700 shadow-xs border border-slate-200"
                      : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 sm:space-y-6 px-3 py-4 sm:px-6 sm:py-6">
        {/* Role Access Banner */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
            isSuperAdmin
              ? "border-indigo-200 bg-indigo-50/70 text-indigo-950"
              : currentUser.role === "admin"
                ? "border-amber-200 bg-amber-50/70 text-amber-950"
                : isGuard
                  ? "border-sky-200 bg-sky-50/70 text-sky-950"
                  : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
          }`}
        >
          <div>
            <span className="font-semibold">
              Signed in as {ROLE_LABELS[currentUser.role]}:
            </span>{" "}
            {isSuperAdmin
              ? "Master building access outside the 28 flats — create/manage users, edit flat owner details, and oversee maintenance & expenses."
              : currentUser.role === "admin"
                ? `Flat ${currentUser.flatNumber} Admin — maintain monthly ₹1,300 maintenance payments, record building expenses, and edit flat owner details.`
                : isGuard
                  ? "Main Gate security access active — record visitors, click visitor photos, and call flat residents directly."
                  : `Flat ${currentUser.flatNumber} Resident — view ongoing month collections, expense reports, building fund balance, and your flat's visitor log.`}
          </div>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="w-full sm:w-auto shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              + Create User
            </button>
          )}
        </div>

        {activeTab === "visitors" ? (
          <VisitorPanel
            currentUser={currentUser}
            users={users}
            visitors={visitors}
            onVisitorsChange={onVisitorsChange}
          />
        ) : activeTab === "family" && !isGuard ? (
          <FlatDetailsPanel
            currentUser={currentUser}
            profiles={flatProfiles}
            onProfilesChange={onFlatProfilesChange}
          />
        ) : (activeTab === "maintenance" || activeTab === "reports") &&
          finance ? (
          <FinancePanel
            mode={activeTab}
            finance={finance}
            canManageFinance={canManageFinance}
            currentUserFlat={currentUser.flatNumber}
            onFinanceChange={onFinanceChange}
          />
        ) : (
          <>
            {/* Summary KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-slate-500">
              Total Building Flats
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {TOTAL_FLATS}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {stats.occupiedFlatCount} of {TOTAL_FLATS} flats active
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-slate-500">
              Registered Logins
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {stats.totalUsers}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {stats.activeCount} active accounts
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-slate-500">
              Flat Admin (1 of 28)
            </div>
            <div className="mt-1.5 text-lg font-bold text-slate-900 truncate">
              {stats.adminUser
                ? `Flat ${stats.adminUser.flatNumber} — ${stats.adminUser.name}`
                : "Not Assigned"}
            </div>
            <div className="mt-1 text-xs font-mono text-slate-500">
              {stats.adminUser ? stats.adminUser.phone : "Assign via Super Admin"}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-slate-500">
              Super Admin
            </div>
            <div className="mt-1.5 text-lg font-bold text-slate-900">
              1 Master Account
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Outside 28 flats • Can create users
            </div>
          </div>
        </section>

        {/* 28-Flat Floor-by-Floor Interactive Grid */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                4 Floors • 28 Flats Overview (7 Flats / Floor)
              </h2>
              <p className="text-xs text-slate-500">
                Click any flat tile (101–407) to filter the user table below.
              </p>
            </div>
            {selectedFlat && (
              <button
                type="button"
                onClick={() => setSelectedFlat(null)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Clear Flat {selectedFlat} filter
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            {FLOORS.map((floor) => (
              <div
                key={floor.floorNumber}
                className="flex flex-col sm:flex-row sm:items-center gap-2.5"
              >
                <div className="w-24 shrink-0 text-xs font-semibold text-slate-500">
                  {floor.label}
                </div>
                <div className="flex-1 grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {floor.flats.map((flat) => {
                    const info = flatStatusMap.get(flat);
                    const isSelected = selectedFlat === flat;
                    const isMine = currentUser.flatNumber === flat;
                    const isAdminFlat = info?.hasAdmin;
                    const hasUsers = (info?.users.length ?? 0) > 0;

                    return (
                      <button
                        key={flat}
                        type="button"
                        onClick={() =>
                          setSelectedFlat((prev) =>
                            prev === flat ? null : flat
                          )
                        }
                        className={`rounded-xl border px-2 py-2 text-center transition-all ${
                          isSelected
                            ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                            : isAdminFlat
                              ? "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-400"
                              : hasUsers
                                ? "border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-white"
                                : "border-dashed border-slate-300 bg-white text-slate-400 hover:border-slate-400"
                        }`}
                      >
                        <div className="text-xs font-bold">{flat}</div>
                        <div
                          className={`mt-0.5 text-[10px] font-medium ${
                            isSelected
                              ? "text-indigo-100"
                              : isAdminFlat
                                ? "text-amber-700"
                                : "text-slate-500"
                          }`}
                        >
                          {isAdminFlat
                            ? "Admin"
                            : isMine
                              ? "Yours"
                              : hasUsers
                                ? `${info?.users.length} usr`
                                : "Empty"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* User Table Section */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  User Directory Table
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {filteredUsers.length} of {users.length} accounts in
                  MongoDB (<code className="font-mono">bh12.users</code>)
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, phone, flat..."
                  className="w-full sm:w-56 rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />

                <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
                  <select
                    value={roleFilter}
                    onChange={(e) =>
                      setRoleFilter(e.target.value as "all" | UserRole)
                    }
                    aria-label="Filter by role"
                    className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="all">All Roles</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="admin">Admin</option>
                    <option value="resident">Resident</option>
                    <option value="guard">Guard</option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as "all" | UserStatus)
                    }
                    aria-label="Filter by status"
                    className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="all">All Status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="w-full sm:w-auto rounded-xl bg-indigo-600 px-3.5 py-2 sm:py-1.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                  >
                    + Create User
                  </button>
                )}
              </div>
            </div>

            {actionError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {actionError}
              </div>
            )}
          </div>

          {/* Mobile Card View (< md) */}
          <div className="divide-y divide-slate-100 md:hidden">
            {filteredUsers.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-slate-500">
                No users match your current filter.
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isSelf = user.id === currentUser.id;
                const isBusy = busyUserId === user.id;

                return (
                  <div
                    key={user.id}
                    className={`p-4 space-y-3 ${
                      isSelf ? "bg-indigo-50/30" : "bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {user.flatNumber ? (
                          <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800">
                            Flat {user.flatNumber} • F
                            {getFloorFromFlat(user.flatNumber)}
                          </span>
                        ) : user.role === "guard" ? (
                          <span className="inline-flex items-center rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                            Main Gate
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                            Building HQ
                          </span>
                        )}
                        <RoleBadge role={user.role} />
                      </div>
                      <StatusBadge status={user.status} />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {user.name}
                          {isSelf && (
                            <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              You
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {user.occupancy}
                        </div>
                      </div>
                      <a
                        href={`tel:${user.phone}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-800"
                      >
                        {user.phone}
                      </a>
                    </div>

                    {canEditFlatOwners &&
                      user.role !== "super_admin" &&
                      user.role !== "guard" && (
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          {confirmDeleteId === user.id && isSuperAdmin ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDelete(user.id)}
                                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setEditingUser(user)}
                                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                              >
                                Edit
                              </button>

                              {isSuperAdmin && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRoleSwitch(user)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                  >
                                    {user.role === "admin"
                                      ? "Make Resident"
                                      : "Make Admin"}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleToggleStatus(user)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                  >
                                    {user.status === "active"
                                      ? "Deactivate"
                                      : "Activate"}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteId(user.id)}
                                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Flat No.</th>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Occupancy</th>
                  <th className="px-5 py-3">Status</th>
                  {canEditFlatOwners && (
                    <th className="px-5 py-3 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canEditFlatOwners ? 7 : 6}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      No users match your current filter.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isSelf = user.id === currentUser.id;
                    const isBusy = busyUserId === user.id;

                    return (
                      <tr
                        key={user.id}
                        className={`transition-colors hover:bg-slate-50/80 ${
                          isSelf ? "bg-indigo-50/30" : "bg-white"
                        }`}
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {user.flatNumber ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800">
                                Flat {user.flatNumber}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                F{getFloorFromFlat(user.flatNumber)}
                              </span>
                            </div>
                          ) : user.role === "guard" ? (
                            <span className="inline-flex items-center rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                              Main Gate
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                              Building HQ
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-slate-900">
                            {user.name}
                            {isSelf && (
                              <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                You
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-slate-700">
                          {user.phone}
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <RoleBadge role={user.role} />
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap text-xs text-slate-600">
                          {user.occupancy}
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <StatusBadge status={user.status} />
                        </td>

                        {canEditFlatOwners && (
                          <td className="px-5 py-3.5 whitespace-nowrap text-right">
                            {user.role === "super_admin" ? (
                              <span className="text-xs text-slate-400">
                                Master Account
                              </span>
                            ) : user.role === "guard" ? (
                              <span className="text-xs text-slate-400">
                                Gate Security
                              </span>
                            ) : confirmDeleteId === user.id && isSuperAdmin ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDelete(user.id)}
                                  className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setEditingUser(user)}
                                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                                >
                                  Edit
                                </button>

                                {isSuperAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleRoleSwitch(user)}
                                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                    >
                                      {user.role === "admin"
                                        ? "Make Resident"
                                        : "Make Admin"}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleToggleStatus(user)}
                                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                    >
                                      {user.status === "active"
                                        ? "Deactivate"
                                        : "Activate"}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setConfirmDeleteId(user.id)
                                      }
                                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                                    >
                                      Delete
                                    </button>
                                  </>
                                )}
                              </div>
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
          </>
        )}
      </main>

      {showCreateModal && isSuperAdmin && (
        <CreateUserModal
          users={users}
          onClose={() => setShowCreateModal(false)}
          onCreated={(updatedUsers) => {
            onUsersChange(updatedUsers);
            void refreshFinance();
          }}
        />
      )}

      {editingUser && canEditFlatOwners && (
        <EditUserModal
          user={editingUser}
          isSuperAdmin={isSuperAdmin}
          onClose={() => setEditingUser(null)}
          onUpdated={(updatedUser, updatedUsers) => {
            onUsersChange(updatedUsers);
            if (updatedUser.id === currentUser.id) {
              onCurrentUserChange(updatedUser);
            }
            void refreshFinance();
          }}
        />
      )}
    </div>
  );
}
