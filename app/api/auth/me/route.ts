import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";

export async function GET() {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ user }, { status: 200 });
}
