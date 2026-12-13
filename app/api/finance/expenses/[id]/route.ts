import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import { deleteExpense, getFinanceSnapshot } from "@/lib/finance";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (currentUser.role !== "admin" && currentUser.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only Admin can delete building expenses." },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month") ?? undefined;

    await deleteExpense(id);
    const finance = await getFinanceSnapshot(month);
    return NextResponse.json({ finance }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete expense.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
