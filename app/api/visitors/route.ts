import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import { createVisitorEntry, listVisitorsForUser } from "@/lib/visitors";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

export async function GET() {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const visitors = await listVisitorsForUser(currentUser);
    return NextResponse.json({ visitors }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load visitors.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  await connection();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (currentUser.role !== "guard" && currentUser.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only Guard can record visitor entries." },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const visitorName = String(formData.get("visitorName") ?? "");
    const visitorType = String(formData.get("visitorType") ?? "");
    const flatNumber = String(formData.get("flatNumber") ?? "");
    const photoEntry = formData.get("photo");

    let imageBuffer: Buffer | null = null;
    if (photoEntry instanceof File && photoEntry.size > 0) {
      if (photoEntry.size > MAX_PHOTO_BYTES) {
        return NextResponse.json(
          { error: "Visitor photo must be under 10 MB." },
          { status: 400 }
        );
      }
      const arrayBuf = await photoEntry.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuf);
    }

    const visitor = await createVisitorEntry({
      visitorName,
      visitorType,
      flatNumber,
      imageBuffer,
      actorId: currentUser.id,
      actorName: currentUser.name,
    });

    const visitors = await listVisitorsForUser(currentUser);
    return NextResponse.json({ visitor, visitors }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save visitor entry.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
