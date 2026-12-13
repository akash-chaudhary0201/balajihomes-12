"use client";

import { useState, type FormEvent } from "react";
import {
  DEMO_LOGIN_PRESETS,
  type DemoLoginPreset,
  type PublicUser,
  type UserRole,
} from "@/lib/demo-credentials";
import type { FinanceSnapshot } from "@/lib/finance-types";
import type { VisitorRecord } from "@/lib/visitor-types";
import type { FlatProfile } from "@/lib/flat-profile-types";
import { RoleBadge } from "@/components/RoleBadge";

interface LoginFormProps {
  presets?: DemoLoginPreset[];
  onSuccess: (
    user: PublicUser,
    users: PublicUser[],
    finance: FinanceSnapshot | null,
    visitors: VisitorRecord[],
    flatProfiles: FlatProfile[]
  ) => void;
}

export function LoginForm({
  presets = DEMO_LOGIN_PRESETS,
  onSuccess,
}: LoginFormProps) {
  const defaultPreset = presets[0] ?? DEMO_LOGIN_PRESETS[0];

  const [selectedRole, setSelectedRole] = useState<UserRole>(
    defaultPreset.role
  );
  const [phone, setPhone] = useState(defaultPreset.phone);
  const [password, setPassword] = useState(defaultPreset.password);
  const [showPassword, setShowPassword] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function selectPreset(role: UserRole) {
    const preset = presets.find((p) => p.role === role);
    if (!preset) return;
    setSelectedRole(role);
    setPhone(preset.phone);
    setPassword(preset.password);
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      });

      const data = (await res.json()) as {
        user?: PublicUser;
        users?: PublicUser[];
        finance?: FinanceSnapshot | null;
        visitors?: VisitorRecord[];
        flatProfiles?: FlatProfile[];
        error?: string;
      };

      if (!res.ok || !data.user || !data.users) {
        setError(data.error ?? "Login failed. Please check credentials.");
        return;
      }

      onSuccess(
        data.user,
        data.users,
        data.finance ?? null,
        data.visitors ?? [],
        data.flatProfiles ?? []
      );
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-3 py-6 sm:px-4 sm:py-10 flex items-center justify-center">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Info & 4-Login Overview (Desktop only) */}
        <div className="hidden lg:flex lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              BH12 Residency Portal • 28 Flats
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
              Apartment Building Management & Resident Portal
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Dedicated portal for all <strong>28 flats</strong> across{" "}
              <strong>4 floors</strong> (101–107, 201–207, 301–307, 401–407),{" "}
              <strong>1 Super Admin</strong>, and{" "}
              <strong>1 Main Gate Guard</strong>.
            </p>

            <div className="mt-6 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                4 Hardcoded Login Presets (Click to paste into form)
              </div>

              {presets.map((preset) => {
                const isSelected = selectedRole === preset.role;
                return (
                  <button
                    key={preset.role}
                    type="button"
                    onClick={() => selectPreset(preset.role)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-all ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-500/15"
                        : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <RoleBadge role={preset.role} />
                        <span className="text-xs font-medium text-slate-500">
                          {preset.badge}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-indigo-600">
                        {isSelected ? "Selected" : "Use credentials"}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-slate-600">
                      {preset.description}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 font-mono">
                      <span>Phone: {preset.phone}</span>
                      <span>Pass: {preset.password}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            All 28 flat accounts (101–407) are pre-seeded in MongoDB (
            <code className="font-mono text-slate-800">bh12.users</code>).
            Resident flats use phone{" "}
            <code className="font-mono text-slate-800">9000000&lt;flat&gt;</code>{" "}
            (e.g. <code className="font-mono text-slate-800">9000000201</code>)
            with password{" "}
            <code className="font-mono text-slate-800">Resident@123</code>.
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm flex flex-col justify-center">
          <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 lg:hidden">
            BH12 Residency Portal • 28 Flats
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Sign in</h2>
            <p className="mt-1 text-sm text-slate-600">
              Select one of the 4 login roles or enter any registered phone
              number and password.
            </p>
          </div>

          {/* Role Quick-Switch Tabs */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-slate-100 p-1">
            {presets.map((preset) => {
              const active = selectedRole === preset.role;
              return (
                <button
                  key={preset.role}
                  type="button"
                  onClick={() => selectPreset(preset.role)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    active
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-phone"
                className="block text-sm font-medium text-slate-700"
              >
                Phone Number
              </label>
              <input
                id="login-phone"
                type="text"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter 10-digit phone number"
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign In to BH12 Portal"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
