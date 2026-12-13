import "server-only";
import type { Collection, ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { FLAT_NUMBERS, getFloorFromFlat, type PublicUser } from "@/lib/demo-credentials";
import { listUsers } from "@/lib/users";
import { uploadVisitorImage } from "@/lib/cloudinary";
import {
  VISITOR_TYPES,
  type VisitorRecord,
  type VisitorType,
} from "@/lib/visitor-types";

interface VisitorDoc {
  _id?: ObjectId;
  visitorName: string;
  visitorType: VisitorType;
  flatNumber: string;
  floorNumber: number;
  residentName: string;
  residentPhone: string;
  imageUrl: string | null;
  imagePublicId: string | null;
  recordedById: string;
  recordedByName: string;
  createdAt: Date;
}

const VISITORS_COLLECTION = "visitors";
let setupPromise: Promise<void> | null = null;

async function getVisitorsCollection(): Promise<Collection<VisitorDoc>> {
  const db = await getDb();
  return db.collection<VisitorDoc>(VISITORS_COLLECTION);
}

export async function ensureVisitorsSetup(): Promise<void> {
  if (!setupPromise) {
    setupPromise = (async () => {
      const col = await getVisitorsCollection();
      await Promise.all([
        col.createIndex({ createdAt: -1 }),
        col.createIndex({ flatNumber: 1, createdAt: -1 }),
      ]);
    })().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }

  return setupPromise;
}

function toVisitorRecord(doc: VisitorDoc): VisitorRecord {
  return {
    id: doc._id ? doc._id.toString() : "",
    visitorName: doc.visitorName,
    visitorType: doc.visitorType,
    flatNumber: doc.flatNumber,
    floorNumber: doc.floorNumber,
    residentName: doc.residentName,
    residentPhone: doc.residentPhone,
    imageUrl: doc.imageUrl,
    recordedByName: doc.recordedByName,
    createdAt: doc.createdAt.toISOString(),
  };
}

/**
 * Super Admin and Guard see all visitor entries across all 28 flats.
 * Admin and Resident users only see entries for their own flat.
 */
export async function listVisitorsForUser(
  user: PublicUser
): Promise<VisitorRecord[]> {
  await ensureVisitorsSetup();
  const col = await getVisitorsCollection();

  const canViewAll = user.role === "super_admin" || user.role === "guard";
  const filter = canViewAll
    ? {}
    : { flatNumber: user.flatNumber ?? "__none__" };

  const docs = await col
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();

  return docs.map(toVisitorRecord);
}

export async function createVisitorEntry(input: {
  visitorName: string;
  visitorType: string;
  flatNumber: string;
  imageBuffer?: Buffer | null;
  actorId: string;
  actorName: string;
}): Promise<VisitorRecord> {
  await ensureVisitorsSetup();

  const visitorName = input.visitorName.trim();
  const flatNumber = input.flatNumber.trim();
  const visitorType = input.visitorType.trim() as VisitorType;

  if (!visitorName) {
    throw new Error("Visitor name is required.");
  }
  if (!VISITOR_TYPES.includes(visitorType)) {
    throw new Error("Please select a valid visitor type.");
  }
  if (!FLAT_NUMBERS.includes(flatNumber)) {
    throw new Error("Please select a valid flat number (101–407).");
  }

  const users = await listUsers();
  const flatUsers = users.filter(
    (u) => u.flatNumber === flatNumber && u.status === "active"
  );
  const primaryResident =
    flatUsers.find((u) => u.role === "admin") ??
    flatUsers[0] ??
    users.find((u) => u.flatNumber === flatNumber);

  const residentName = primaryResident?.name ?? `Flat ${flatNumber}`;
  const residentPhone = primaryResident?.phone ?? "";

  let imageUrl: string | null = null;
  let imagePublicId: string | null = null;
  if (input.imageBuffer && input.imageBuffer.length > 0) {
    const uploaded = await uploadVisitorImage(input.imageBuffer);
    imageUrl = uploaded.url;
    imagePublicId = uploaded.publicId;
  }

  const col = await getVisitorsCollection();
  const doc: VisitorDoc = {
    visitorName,
    visitorType,
    flatNumber,
    floorNumber: getFloorFromFlat(flatNumber) ?? 1,
    residentName,
    residentPhone,
    imageUrl,
    imagePublicId,
    recordedById: input.actorId,
    recordedByName: input.actorName,
    createdAt: new Date(),
  };

  const result = await col.insertOne(doc);
  return toVisitorRecord({ ...doc, _id: result.insertedId });
}
