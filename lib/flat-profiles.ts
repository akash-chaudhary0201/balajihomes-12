import "server-only";
import { randomUUID } from "node:crypto";
import type { Collection } from "mongodb";
import { getDb } from "@/lib/mongodb";
import {
  FLAT_NUMBERS,
  getFloorFromFlat,
  type PublicUser,
} from "@/lib/demo-credentials";
import { listUsers } from "@/lib/users";
import {
  FAMILY_RELATIONS,
  VEHICLE_TYPES,
  type FamilyMember,
  type FamilyRelation,
  type FlatProfile,
  type VehicleRecord,
  type VehicleType,
} from "@/lib/flat-profile-types";

interface FlatProfileDoc {
  flatNumber: string;
  familyMembers: FamilyMember[];
  vehicles: VehicleRecord[];
  updatedById: string;
  updatedByName: string;
  updatedAt: Date;
}

const FLAT_PROFILES_COLLECTION = "flat_profiles";
let setupPromise: Promise<void> | null = null;

async function getFlatProfilesCollection(): Promise<Collection<FlatProfileDoc>> {
  const db = await getDb();
  return db.collection<FlatProfileDoc>(FLAT_PROFILES_COLLECTION);
}

export async function ensureFlatProfilesSetup(): Promise<void> {
  if (!setupPromise) {
    setupPromise = (async () => {
      const col = await getFlatProfilesCollection();
      await col.createIndex({ flatNumber: 1 }, { unique: true });
    })().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }

  return setupPromise;
}

/**
 * Returns profiles for all 28 flats.
 * - Vehicle details are visible to Super Admin, Admin, and all Residents.
 * - Family tree is strictly visible only to Admin & Super Admin across all flats,
 *   plus each Resident's own flat.
 */
export async function listFlatProfilesForUser(
  user: PublicUser
): Promise<FlatProfile[]> {
  if (user.role === "guard") {
    return [];
  }

  await ensureFlatProfilesSetup();
  const [col, users] = await Promise.all([
    getFlatProfilesCollection(),
    listUsers(),
  ]);

  const docs = await col.find({}).toArray();
  const docByFlat = new Map(docs.map((d) => [d.flatNumber, d]));

  const ownerByFlat = new Map<string, PublicUser>();
  for (const u of users) {
    if (!u.flatNumber) continue;
    const existing = ownerByFlat.get(u.flatNumber);
    if (!existing || u.role === "admin") {
      ownerByFlat.set(u.flatNumber, u);
    }
  }

  const canViewAllFamilyTrees =
    user.role === "super_admin" || user.role === "admin";

  return FLAT_NUMBERS.map((flatNumber) => {
    const owner = ownerByFlat.get(flatNumber);
    const doc = docByFlat.get(flatNumber);
    const familyVisible =
      canViewAllFamilyTrees || user.flatNumber === flatNumber;

    return {
      flatNumber,
      floorNumber: getFloorFromFlat(flatNumber) ?? 1,
      ownerName: owner?.name ?? `Flat ${flatNumber}`,
      ownerPhone: owner?.phone ?? "",
      familyMembers: familyVisible ? (doc?.familyMembers ?? []) : [],
      familyVisible,
      vehicles: doc?.vehicles ?? [],
      updatedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
    };
  });
}

function assertCanModifyFlat(user: PublicUser, flatNumber: string) {
  if (!FLAT_NUMBERS.includes(flatNumber)) {
    throw new Error("Please select a valid flat number (101–407).");
  }
  if (user.role === "super_admin" || user.role === "admin") {
    return;
  }
  if (user.role === "resident" && user.flatNumber === flatNumber) {
    return;
  }
  throw new Error("You can only modify details for your own flat.");
}

export async function addFamilyMember(input: {
  actor: PublicUser;
  flatNumber: string;
  name: string;
  relation: string;
  age?: string;
  phone?: string;
  occupation?: string;
}): Promise<void> {
  const flatNumber = input.flatNumber.trim();
  assertCanModifyFlat(input.actor, flatNumber);

  const name = input.name.trim();
  const relation = input.relation.trim() as FamilyRelation;
  if (!name) {
    throw new Error("Family member name is required.");
  }
  if (!FAMILY_RELATIONS.includes(relation)) {
    throw new Error("Please select a valid relation.");
  }

  await ensureFlatProfilesSetup();
  const col = await getFlatProfilesCollection();
  const now = new Date();

  const member: FamilyMember = {
    id: randomUUID(),
    name,
    relation,
    age: (input.age ?? "").trim(),
    phone: (input.phone ?? "").trim(),
    occupation: (input.occupation ?? "").trim(),
    createdAt: now.toISOString(),
  };

  await col.updateOne(
    { flatNumber },
    {
      $setOnInsert: {
        flatNumber,
        vehicles: [],
      },
      $push: { familyMembers: member },
      $set: {
        updatedById: input.actor.id,
        updatedByName: input.actor.name,
        updatedAt: now,
      },
    },
    { upsert: true }
  );
}

export async function removeFamilyMember(input: {
  actor: PublicUser;
  flatNumber: string;
  memberId: string;
}): Promise<void> {
  const flatNumber = input.flatNumber.trim();
  assertCanModifyFlat(input.actor, flatNumber);

  if (!input.memberId.trim()) {
    throw new Error("Member ID is required.");
  }

  await ensureFlatProfilesSetup();
  const col = await getFlatProfilesCollection();
  await col.updateOne(
    { flatNumber },
    {
      $pull: { familyMembers: { id: input.memberId } },
      $set: {
        updatedById: input.actor.id,
        updatedByName: input.actor.name,
        updatedAt: new Date(),
      },
    }
  );
}

export async function addVehicle(input: {
  actor: PublicUser;
  flatNumber: string;
  vehicleType: string;
  vehicleNumber: string;
  model?: string;
  color?: string;
  parkingSlot?: string;
}): Promise<void> {
  const flatNumber = input.flatNumber.trim();
  assertCanModifyFlat(input.actor, flatNumber);

  const vehicleType = input.vehicleType.trim() as VehicleType;
  const vehicleNumber = input.vehicleNumber.trim().toUpperCase();

  if (!VEHICLE_TYPES.includes(vehicleType)) {
    throw new Error("Please select a valid vehicle type.");
  }
  if (!vehicleNumber || vehicleNumber.length < 4) {
    throw new Error("Please enter a valid vehicle number.");
  }

  await ensureFlatProfilesSetup();
  const col = await getFlatProfilesCollection();
  const now = new Date();

  const vehicle: VehicleRecord = {
    id: randomUUID(),
    vehicleType,
    vehicleNumber,
    model: (input.model ?? "").trim(),
    color: (input.color ?? "").trim(),
    parkingSlot: (input.parkingSlot ?? "").trim().toUpperCase(),
    createdAt: now.toISOString(),
  };

  await col.updateOne(
    { flatNumber },
    {
      $setOnInsert: {
        flatNumber,
        familyMembers: [],
      },
      $push: { vehicles: vehicle },
      $set: {
        updatedById: input.actor.id,
        updatedByName: input.actor.name,
        updatedAt: now,
      },
    },
    { upsert: true }
  );
}

export async function removeVehicle(input: {
  actor: PublicUser;
  flatNumber: string;
  vehicleId: string;
}): Promise<void> {
  const flatNumber = input.flatNumber.trim();
  assertCanModifyFlat(input.actor, flatNumber);

  if (!input.vehicleId.trim()) {
    throw new Error("Vehicle ID is required.");
  }

  await ensureFlatProfilesSetup();
  const col = await getFlatProfilesCollection();
  await col.updateOne(
    { flatNumber },
    {
      $pull: { vehicles: { id: input.vehicleId } },
      $set: {
        updatedById: input.actor.id,
        updatedByName: input.actor.name,
        updatedAt: new Date(),
      },
    }
  );
}
