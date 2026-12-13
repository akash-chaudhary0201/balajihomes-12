import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import {
  getFinanceSnapshot,
  markAllFlatsPaidForMonth,
  setFlatMaintenanceStatus,
} from "@/lib/finance";
import type { MaintenanceStatus, PaymentMode } from "@/lib/finance-types";

export async function POST(request: Request) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (currentUser.role !== "admin" && currentUser.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only Admin can maintain monthly maintenance records." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: "single" | "mark_all_paid";
      flatNumber?: string;
      month?: string;
      status?: MaintenanceStatus;
      paymentMode?: PaymentMode;
      note?: string;
    };

    const month = body.month ?? "";

    if (body.action === "mark_all_paid") {
      await markAllFlatsPaidForMonth({
        month,
        paymentMode: body.paymentMode,
        actorId: currentUser.id,
        actorName: currentUser.name,
      });
    } else {
      await setFlatMaintenanceStatus({
        flatNumber: body.flatNumber ?? "",
        month,
        status: body.status === "paid" ? "paid" : "pending",
        paymentMode: body.paymentMode,
        note: body.note,
        actorId: currentUser.id,
        actorName: currentUser.name,
      });
    }

    const finance = await getFinanceSnapshot(month);
    return NextResponse.json({ finance }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to update maintenance payment.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
