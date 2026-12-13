"use client";

import { useState, type FormEvent } from "react";
import {
  FLOORS,
  type OccupancyType,
  type PublicUser,
  type UserStatus,
} from "@/lib/demo-credentials";
import { RoleBadge } from "@/components/RoleBadge";

interface EditUserModalProps {
  user: PublicUser;
  isSuperAdmin: boolean;
  onClose: () => void;
  onUpdated: (updatedUser: PublicUser, users: PublicUser[]) => void;
}

export function EditUserModal({
  user,
  isSuperAdmin,
  onClose,
  onUpdated,
}: EditUserModalProps) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [flatNumber, setFlatNumber] = useState(user.flatNumber ?? "101");
  const [occupancy, setOccupancy] = useState<OccupancyType>(user.occupancy);
  const [role, setRole] = useState<"admin" | "resident">(
    user.role === "admin" ? "admin" : "resident"
  );
  const [status, setStatus] = useState<UserStatus>(user.status);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload: Record<string, string> = {
        name,
        phone,
        flatNumber,
        occupancy,
      };

      if (isSuperAdmin) {
        payload.role = role;
        payload.status = status;
        if (password.trim()) {
          payload.password = password.trim();
        }
      }

      const res = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        user?: PublicUser;
        users?: PublicUser[];
        error?: string;
      };

      if (!res.ok || !data.user || !data.users) {
        setError(data.error ?? "Failed to update user details.");
        return;
      }

      onUpdated(data.user, data.users);
      onClose();
    } catch {
      setError("Network error while updating user details.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-3 sm:p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Edit Flat Owner Details
              </h2>
              <RoleBadge role={user.role} />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {isSuperAdmin
                ? "Super Admin access: update owner name, phone, flat, occupancy, role, status, or password."
                : "Admin access: update flat owner name, phone number, flat assignment, and occupancy."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="edit-name"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Full Name
              </label>
              <input
                id="edit-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="edit-phone"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Phone Number (Login ID)
              </label>
              <input
                id="edit-phone"
                type="text"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="edit-flat"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Flat Number
              </label>
              <select
                id="edit-flat"
                value={flatNumber}
                onChange={(e) => setFlatNumber(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {FLOORS.map((floor) => (
                  <optgroup
                    key={floor.floorNumber}
                    label={`${floor.label} (${floor.flats[0]}–${
                      floor.flats[floor.flats.length - 1]
                    })`}
                  >
                    {floor.flats.map((num) => (
                      <option key={num} value={num}>
                        Flat {num}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-occupancy"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Occupancy Type
              </label>
              <select
                id="edit-occupancy"
                value={occupancy}
                onChange={(e) =>
                  setOccupancy(e.target.value as OccupancyType)
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Owner">Owner</option>
                <option value="Tenant">Tenant</option>
                <option value="Committee">Committee</option>
              </select>
            </div>

            {isSuperAdmin ? (
              <>
                <div>
                  <label
                    htmlFor="edit-role"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Role
                  </label>
                  <select
                    id="edit-role"
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as "admin" | "resident")
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="resident">Resident</option>
                    <option value="admin">Admin (1 of 28 Flats)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-status"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Account Status
                  </label>
                  <select
                    id="edit-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as UserStatus)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-password"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    New Password (Optional)
                  </label>
                  <input
                    id="edit-password"
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Leave blank to keep current"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </>
            ) : (
              <div>
                <div className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Role (Super Admin Only)
                </div>
                <div className="mt-2">
                  <RoleBadge role={user.role} />
                </div>
              </div>
            )}
          </div>

          {isSuperAdmin && role === "admin" && user.role !== "admin" && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              Promoting this flat to <strong>Admin</strong> will automatically
              set the previous Admin flat back to <strong>Resident</strong>.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
