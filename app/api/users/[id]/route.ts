import { connection, NextResponse } from "next/server";
import {
  deleteUser,
  findUserById,
  getCurrentUser,
  listUsers,
  updateUser,
} from "@/lib/users";
import type { OccupancyType, UserStatus } from "@/lib/demo-credentials";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isSuperAdmin = currentUser.role === "super_admin";
  const isAdmin = currentUser.role === "admin";
  if (!isSuperAdmin && !isAdmin) {
    return NextResponse.json(
      { error: "Only Super Admin or Admin can edit user details." },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const targetUser = await findUserById(id);
    if (!targetUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    if (targetUser.role === "super_admin" || targetUser.role === "guard") {
      return NextResponse.json(
        { error: "System staff account cannot be modified here." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      flatNumber?: string;
      role?: "admin" | "resident";
      occupancy?: OccupancyType;
      status?: UserStatus;
      password?: string;
    };

    if (
      !isSuperAdmin &&
      (body.role !== undefined ||
        body.status !== undefined ||
        (body.password !== undefined && body.password.trim() !== ""))
    ) {
      return NextResponse.json(
        {
          error:
            "Only Super Admin can change roles, account status, or passwords.",
        },
        { status: 403 }
      );
    }

    const user = await updateUser(id, {
      name: body.name,
      phone: body.phone,
      flatNumber: body.flatNumber,
      occupancy: body.occupancy,
      ...(isSuperAdmin
        ? {
            role: body.role,
            status: body.status,
            password: body.password,
          }
        : {}),
    });

    const users = await listUsers();
    return NextResponse.json({ user, users }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update user.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (currentUser.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only Super Admin can delete users." },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    await deleteUser(id, currentUser.id);
    const users = await listUsers();
    return NextResponse.json({ users }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete user.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
