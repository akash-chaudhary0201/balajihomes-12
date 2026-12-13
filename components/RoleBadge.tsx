import {
  ROLE_LABELS,
  type UserRole,
  type UserStatus,
} from "@/lib/demo-credentials";

const ROLE_STYLES: Record<UserRole, string> = {
  super_admin: "bg-indigo-50 text-indigo-700 border-indigo-200",
  admin: "bg-amber-50 text-amber-800 border-amber-200",
  resident: "bg-emerald-50 text-emerald-700 border-emerald-200",
  guard: "bg-sky-50 text-sky-700 border-sky-200",
};

const STATUS_STYLES: Record<UserStatus, string> = {
  active: "bg-green-50 text-green-700 border-green-200",
  inactive: "bg-slate-100 text-slate-600 border-slate-200",
};

export function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_STYLES[role]}`}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}

export function StatusBadge({ status }: { status: UserStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_STYLES[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "active" ? "bg-green-500" : "bg-slate-400"
        }`}
      />
      {status}
    </span>
  );
}
