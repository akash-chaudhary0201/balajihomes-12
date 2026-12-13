import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import {
  addFamilyMember,
  listFlatProfilesForUser,
  removeFamilyMember,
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
      name?: string;
      relation?: string;
      age?: string;
      phone?: string;
      occupation?: string;
    };

    const targetFlat =
      currentUser.role === "resident"
        ? (currentUser.flatNumber ?? "")
        : (body.flatNumber ?? currentUser.flatNumber ?? "");

    await addFamilyMember({
      actor: currentUser,
      flatNumber: targetFlat,
      name: body.name ?? "",
      relation: body.relation ?? "",
      age: body.age,
      phone: body.phone,
      occupation: body.occupation,
    });

    const profiles = await listFlatProfilesForUser(currentUser);
    return NextResponse.json({ profiles }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add family member.";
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
      memberId?: string;
    };

    const targetFlat =
      currentUser.role === "resident"
        ? (currentUser.flatNumber ?? "")
        : (body.flatNumber ?? currentUser.flatNumber ?? "");

    await removeFamilyMember({
      actor: currentUser,
      flatNumber: targetFlat,
      memberId: body.memberId ?? "",
    });

    const profiles = await listFlatProfilesForUser(currentUser);
    return NextResponse.json({ profiles }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to remove family member.";
    const status = message.includes("only modify") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
