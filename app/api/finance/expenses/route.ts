import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import { addExpense, getFinanceSnapshot } from "@/lib/finance";
import type { PaymentMode } from "@/lib/finance-types";

export async function POST(request: Request) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (currentUser.role !== "admin" && currentUser.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only Admin can add building expenses." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      category?: string;
      amount?: number;
      date?: string;
      paymentMode?: PaymentMode;
      vendor?: string;
      notes?: string;
      selectedMonth?: string;
    };

    const expense = await addExpense({
      title: body.title ?? "",
      category: body.category ?? "",
      amount: Number(body.amount),
      date: body.date ?? "",
      paymentMode: body.paymentMode,
      vendor: body.vendor,
      notes: body.notes,
      actorId: currentUser.id,
      actorName: currentUser.name,
    });

    const finance = await getFinanceSnapshot(
      body.selectedMonth || expense.month
    );
    return NextResponse.json({ expense, finance }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add expense.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
