import { connection, NextResponse } from "next/server";
import { pingDatabase } from "@/lib/mongodb";

export async function GET() {
  await connection();

  try {
    const status = await pingDatabase();
    return NextResponse.json(
      {
        connected: status.ok,
        database: status.dbName,
      },
      { status: status.ok ? 200 : 503 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to connect to MongoDB.";
    return NextResponse.json(
      {
        connected: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
