"use client";

import { useState, type FormEvent } from "react";
import {
  FLOORS,
  type OccupancyType,
  type PublicUser,
} from "@/lib/demo-credentials";

interface CreateUserModalProps {
  users: PublicUser[];
  onClose: () => void;
  onCreated: (users: PublicUser[]) => void;
}

export function CreateUserModal({
  users,
  onClose,
  onCreated,
}: CreateUserModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [flatNumber, setFlatNumber] = useState("101");
  const [role, setRole] = useState<"resident" | "admin">("resident");
  const [occupancy, setOccupancy] = useState<OccupancyType>("Owner");
  const [password, setPassword] = useState("Resident@123");
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const flatSummaryMap = new Map<string, { count: number; hasAdmin: boolean }>();
  for (const u of users) {
    if (!u.flatNumber) continue;
    const entry = flatSummaryMap.get(u.flatNumber) ?? {
      count: 0,
      hasAdmin: false,
    };
    entry.count += 1;
    if (u.role === "admin") entry.hasAdmin = true;
    flatSummaryMap.set(u.flatNumber, entry);
  }

  function handleRoleChange(nextRole: "resident" | "admin") {
    setRole(nextRole);
    if (nextRole === "admin") {
      setOccupancy("Committee");
      if (!passwordTouched) setPassword("Admin@123");
    } else {
      if (occupancy === "Committee") setOccupancy("Owner");
      if (!passwordTouched) setPassword("Resident@123");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          flatNumber,
          role,
          occupancy,
          password,
        }),
      });

      const data = (await res.json()) as {
        users?: PublicUser[];
        error?: string;
      };

      if (!res.ok || !data.users) {
        setError(data.error ?? "Failed to create user.");
        return;
      }

      onCreated(data.users);
      onClose();
    } catch {
      setError("Network error while creating user.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-3 sm:p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Create Apartment User
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Super Admin access: add a login account for any flat (101–407).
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
                htmlFor="create-name"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Full Name
              </label>
              <input
                id="create-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Kumar"
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="create-phone"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Phone Number (Login ID)
              </label>
              <input
                id="create-phone"
                type="text"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="create-flat"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Flat Number (4 Floors × 7)
              </label>
              <select
                id="create-flat"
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
                    {floor.flats.map((num) => {
                      const info = flatSummaryMap.get(num);
                      const suffix = info
                        ? ` (${info.count} user${info.count > 1 ? "s" : ""}${
                            info.hasAdmin ? " • Admin" : ""
                          })`
                        : " (Vacant)";
                      return (
                        <option key={num} value={num}>
                          Flat {num}
                          {suffix}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="create-role"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Role
              </label>
              <select
                id="create-role"
                value={role}
                onChange={(e) =>
                  handleRoleChange(e.target.value as "resident" | "admin")
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="resident">Resident</option>
                <option value="admin">Admin (1 of 28 Flats)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="create-occupancy"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Occupancy Type
              </label>
              <select
                id="create-occupancy"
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

            <div className="sm:col-span-2">
              <label
                htmlFor="create-password"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Initial Password
              </label>
              <input
                id="create-password"
                type="text"
                value={password}
                onChange={(e) => {
                  setPasswordTouched(true);
                  setPassword(e.target.value);
                }}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {role === "admin" && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              Only 1 of the 28 flats holds the <strong>Admin</strong> role.
              Creating an Admin user will automatically set the previous Admin
              flat back to <strong>Resident</strong>.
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
              {submitting ? "Creating..." : "Create User"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
