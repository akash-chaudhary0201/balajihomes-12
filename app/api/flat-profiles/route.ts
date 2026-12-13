import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import { listFlatProfilesForUser } from "@/lib/flat-profiles";

export async function GET() {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (currentUser.role === "guard") {
    return NextResponse.json(
      { error: "Guard accounts do not have access to flat profiles." },
      { status: 403 }
    );
  }

  try {
    const profiles = await listFlatProfilesForUser(currentUser);
    return NextResponse.json({ profiles }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load flat profiles.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
