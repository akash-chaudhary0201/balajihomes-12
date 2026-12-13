import { connection, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";
import { getLoginPresets } from "@/lib/users";

export async function POST() {
  await connection();
  await clearSessionCookie();
  const presets = await getLoginPresets();
  return NextResponse.json({ ok: true, presets }, { status: 200 });
}
