"use client";

import { useState } from "react";
import type { DemoLoginPreset, PublicUser } from "@/lib/demo-credentials";
import type { FinanceSnapshot } from "@/lib/finance-types";
import type { VisitorRecord } from "@/lib/visitor-types";
import type { FlatProfile } from "@/lib/flat-profile-types";
import { LoginForm } from "@/components/LoginForm";
import { PortalDashboard } from "@/components/PortalDashboard";

interface PortalShellProps {
  initialUser: PublicUser | null;
  initialUsers: PublicUser[];
  initialFinance: FinanceSnapshot | null;
  initialVisitors: VisitorRecord[];
  initialFlatProfiles: FlatProfile[];
  initialPresets: DemoLoginPreset[];
}

export function PortalShell({
  initialUser,
  initialUsers,
  initialFinance,
  initialVisitors,
  initialFlatProfiles,
  initialPresets,
}: PortalShellProps) {
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(
    initialUser
  );
  const [users, setUsers] = useState<PublicUser[]>(initialUsers);
  const [finance, setFinance] = useState<FinanceSnapshot | null>(
    initialFinance
  );
  const [visitors, setVisitors] = useState<VisitorRecord[]>(initialVisitors);
  const [flatProfiles, setFlatProfiles] =
    useState<FlatProfile[]>(initialFlatProfiles);
  const [presets, setPresets] = useState<DemoLoginPreset[]>(initialPresets);

  async function handleLogout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { presets?: DemoLoginPreset[] };
      if (data.presets) setPresets(data.presets);
    }
    setCurrentUser(null);
    setUsers([]);
    setFinance(null);
    setVisitors([]);
    setFlatProfiles([]);
  }

  if (!currentUser || (currentUser.role !== "guard" && !finance)) {
    return (
      <LoginForm
        presets={presets}
        onSuccess={(
          user,
          loadedUsers,
          loadedFinance,
          loadedVisitors,
          loadedProfiles
        ) => {
          setCurrentUser(user);
          setUsers(loadedUsers);
          setFinance(loadedFinance);
          setVisitors(loadedVisitors);
          setFlatProfiles(loadedProfiles);
        }}
      />
    );
  }

  return (
    <PortalDashboard
      currentUser={currentUser}
      users={users}
      finance={finance}
      visitors={visitors}
      flatProfiles={flatProfiles}
      onCurrentUserChange={setCurrentUser}
      onUsersChange={setUsers}
      onFinanceChange={setFinance}
      onVisitorsChange={setVisitors}
      onFlatProfilesChange={setFlatProfiles}
      onLogout={handleLogout}
    />
  );
}
