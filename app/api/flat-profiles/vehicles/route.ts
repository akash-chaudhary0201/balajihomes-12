import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import {
  addVehicle,
  listFlatProfilesForUser,
  removeVehicle,
} from "@/lib/flat-profiles";

export async function POST(request: Request) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (currentUser.role === "guard") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      flatNumber?: string;
      vehicleType?: string;
      vehicleNumber?: string;
      model?: string;
      color?: string;
      parkingSlot?: string;
    };

    const targetFlat =
      currentUser.role === "resident"
        ? (currentUser.flatNumber ?? "")
        : (body.flatNumber ?? currentUser.flatNumber ?? "");

    await addVehicle({
      actor: currentUser,
      flatNumber: targetFlat,
      vehicleType: body.vehicleType ?? "",
      vehicleNumber: body.vehicleNumber ?? "",
      model: body.model,
      color: body.color,
      parkingSlot: body.parkingSlot,
    });

    const profiles = await listFlatProfilesForUser(currentUser);
    return NextResponse.json({ profiles }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add vehicle.";
    const status = message.includes("only modify") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (currentUser.role === "guard") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      flatNumber?: string;
      vehicleId?: string;
    };

    const targetFlat =
      currentUser.role === "resident"
        ? (currentUser.flatNumber ?? "")
        : (body.flatNumber ?? currentUser.flatNumber ?? "");

    await removeVehicle({
      actor: currentUser,
      flatNumber: targetFlat,
      vehicleId: body.vehicleId ?? "",
    });

    const profiles = await listFlatProfilesForUser(currentUser);
    return NextResponse.json({ profiles }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to remove vehicle.";
    const status = message.includes("only modify") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
