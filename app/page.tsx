import { Suspense } from "react";
import { io } from "next/cache";
import { getCurrentUser, getLoginPresets, listUsers } from "@/lib/users";
import { getFinanceSnapshot } from "@/lib/finance";
import { listVisitorsForUser } from "@/lib/visitors";
import { listFlatProfilesForUser } from "@/lib/flat-profiles";
import { PortalShell } from "@/components/PortalShell";

function PortalLoadingFallback() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        <p className="mt-3 text-sm font-medium text-slate-600">
          Loading BH12 Apartment Portal...
        </p>
      </div>
    </div>
  );
}

async function PortalGate() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    await io();
    const initialPresets = await getLoginPresets();
    return (
      <PortalShell
        initialUser={null}
        initialUsers={[]}
        initialFinance={null}
        initialVisitors={[]}
        initialFlatProfiles={[]}
        initialPresets={initialPresets}
      />
    );
  }

  await io();
  const [
    initialUsers,
    initialFinance,
    initialVisitors,
    initialFlatProfiles,
    initialPresets,
  ] = await Promise.all([
    listUsers(),
    currentUser.role === "guard"
      ? Promise.resolve(null)
      : getFinanceSnapshot(),
    listVisitorsForUser(currentUser),
    listFlatProfilesForUser(currentUser),
    getLoginPresets(),
  ]);

  return (
    <PortalShell
      initialUser={currentUser}
      initialUsers={initialUsers}
      initialFinance={initialFinance}
      initialVisitors={initialVisitors}
      initialFlatProfiles={initialFlatProfiles}
      initialPresets={initialPresets}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<PortalLoadingFallback />}>
      <PortalGate />
    </Suspense>
  );
}
