import { connection, NextResponse } from "next/server";
import { createUser, getCurrentUser, listUsers } from "@/lib/users";
import type { OccupancyType } from "@/lib/demo-credentials";

export async function GET() {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const users = await listUsers();
  return NextResponse.json({ users }, { status: 200 });
}

export async function POST(request: Request) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (currentUser.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only Super Admin can create users." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      flatNumber?: string;
      role?: "admin" | "resident";
      occupancy?: OccupancyType;
      password?: string;
    };

    const user = await createUser({
      name: body.name ?? "",
      phone: body.phone ?? "",
      flatNumber: body.flatNumber ?? "",
      role: body.role === "admin" ? "admin" : "resident",
      occupancy: body.occupancy,
      password: body.password,
    });

    const users = await listUsers();
    return NextResponse.json({ user, users }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create user.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
