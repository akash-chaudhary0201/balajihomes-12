import { connection, NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { authenticateUser, listUsers } from "@/lib/users";
import { getFinanceSnapshot } from "@/lib/finance";
import { listVisitorsForUser } from "@/lib/visitors";
import { listFlatProfilesForUser } from "@/lib/flat-profiles";

export async function POST(request: Request) {
  await connection();

  try {
    const body = (await request.json()) as {
      phone?: string;
      password?: string;
    };

    const phone = body.phone?.trim() ?? "";
    const password = body.password ?? "";

    if (!phone || !password) {
      return NextResponse.json(
        { error: "Phone number and password are required." },
        { status: 400 }
      );
    }

    const user = await authenticateUser(phone, password);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid phone number or password." },
        { status: 401 }
      );
    }

    await setSessionCookie(user.id);
    const [users, finance, visitors, flatProfiles] = await Promise.all([
      listUsers(),
      user.role === "guard" ? Promise.resolve(null) : getFinanceSnapshot(),
      listVisitorsForUser(user),
      listFlatProfilesForUser(user),
    ]);

    return NextResponse.json(
      { user, users, finance, visitors, flatProfiles },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to sign in.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
