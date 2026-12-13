import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import { getFinanceSnapshot } from "@/lib/finance";

export async function GET(request: Request) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (currentUser.role === "guard") {
    return NextResponse.json(
      { error: "Guard accounts do not have access to building finance." },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month") ?? undefined;
    const finance = await getFinanceSnapshot(month);
    return NextResponse.json({ finance }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load finance data.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
