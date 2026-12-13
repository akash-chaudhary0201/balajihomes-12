import "server-only";
import { ObjectId, type AnyBulkWriteOperation, type Collection } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { hashPassword, verifyPassword } from "@/lib/password";
import { getSessionUserId } from "@/lib/auth";
import {
  DEMO_LOGIN_PRESETS,
  FLAT_NUMBERS,
  type DemoLoginPreset,
  type OccupancyType,
  type PublicUser,
  type UserRole,
  type UserStatus,
} from "@/lib/demo-credentials";

export interface UserDocument {
  _id?: ObjectId;
  name: string;
  phone: string;
  flatNumber: string | null;
  role: UserRole;
  occupancy: OccupancyType;
  status: UserStatus;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserInput {
  name: string;
  phone: string;
  flatNumber: string;
  role: "admin" | "resident";
  occupancy?: OccupancyType;
  password?: string;
}

export interface UpdateUserInput {
  name?: string;
  phone?: string;
  flatNumber?: string | null;
  role?: "admin" | "resident";
  occupancy?: OccupancyType;
  status?: UserStatus;
  password?: string;
}

const USERS_COLLECTION = "users";

const RESIDENT_SEED_NAMES = [
  "Aarav Sharma", // Flat 101 (Admin)
  "Priya Nair", // 102
  "Rohan Verma", // 103
  "Neha Gupta", // 104
  "Vikram Patel", // 105
  "Ananya Iyer", // 106
  "Karan Mehta", // 107
  "Sneha Kulkarni", // 201
  "Arjun Reddy", // 202
  "Divya Joshi", // 203
  "Siddharth Malhotra", // 204
  "Pooja Deshmukh", // 205
  "Rahul Kapoor", // 206
  "Meera Krishnan", // 207
  "Aditya Bansal", // 301
  "Kavita Rao", // 302
  "Nikhil Chatterjee", // 303
  "Ritu Saxena", // 304
  "Manish Tiwari", // 305
  "Shruti Agarwal", // 306
  "Varun Khanna", // 307
  "Nandini Menon", // 401
  "Deepak Mishra", // 402
  "Swati Bhardwaj", // 403
  "Gaurav Chauhan", // 404
  "Ishita Sengupta", // 405
  "Pranav Joshi", // 406
  "Tanvi Sinha", // 407
];

let seedPromise: Promise<void> | null = null;

export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-().]/g, "").trim();
}

export function toPublicUser(doc: UserDocument): PublicUser {
  return {
    id: doc._id ? doc._id.toString() : "",
    name: doc.name,
    phone: doc.phone,
    flatNumber: doc.flatNumber,
    role: doc.role,
    occupancy: doc.occupancy,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function getUsersCollection(): Promise<Collection<UserDocument>> {
  const db = await getDb();
  return db.collection<UserDocument>(USERS_COLLECTION);
}

/**
 * Migrates any legacy sequential flat numbers ("1".."28") to floor-based flat numbers
 * ("101".."107", "201".."207", "301".."307", "401".."407").
 */
async function migrateLegacyFlatNumbers(
  col: Collection<UserDocument>
): Promise<void> {
  const legacyFlats = Array.from({ length: 28 }, (_, i) => String(i + 1));
  const legacyDocs = await col
    .find({ flatNumber: { $in: legacyFlats } })
    .toArray();

  if (legacyDocs.length === 0) return;

  const existingPhones = new Set(
    (await col.find({}, { projection: { phone: 1 } }).toArray()).map(
      (d) => d.phone
    )
  );

  const now = new Date();
  const ops: AnyBulkWriteOperation<UserDocument>[] = [];

  for (const doc of legacyDocs) {
    if (!doc._id || !doc.flatNumber) continue;
    const legacyIndex = Number.parseInt(doc.flatNumber, 10) - 1;
    const mappedFlat = FLAT_NUMBERS[legacyIndex];
    if (!mappedFlat) continue;

    const updateFields: Partial<UserDocument> = {
      flatNumber: mappedFlat,
      updatedAt: now,
    };

    const expectedOldPhone = `9000000${String(101 + legacyIndex)}`;
    const targetNewPhone = `9000000${mappedFlat}`;
    if (
      doc.phone === expectedOldPhone &&
      targetNewPhone !== expectedOldPhone &&
      !existingPhones.has(targetNewPhone)
    ) {
      updateFields.phone = targetNewPhone;
      existingPhones.add(targetNewPhone);
    }

    ops.push({
      updateOne: {
        filter: { _id: doc._id },
        update: { $set: updateFields },
      },
    });
  }

  if (ops.length > 0) {
    await col.bulkWrite(ops);
  }
}

/**
 * Idempotently ensures indexes exist and seeds the initial 30 accounts
 * (1 Super Admin + 1 Main Gate Guard + 1 Admin in Flat 101 + 27 Residents across 102–407).
 */
export async function ensureUsersSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const col = await getUsersCollection();
      await col.createIndex({ phone: 1 }, { unique: true });

      const guardPreset = DEMO_LOGIN_PRESETS.find((p) => p.role === "guard")!;

      const existingCount = await col.countDocuments();
      if (existingCount > 0) {
        await migrateLegacyFlatNumbers(col);
        const guardExists = await col.findOne({ role: "guard" });
        if (!guardExists) {
          const now = new Date();
          await col.insertOne({
            name: "Main Gate Guard",
            phone: guardPreset.phone,
            flatNumber: null,
            role: "guard",
            occupancy: "Security",
            status: "active",
            passwordHash: hashPassword(guardPreset.password),
            createdAt: now,
            updatedAt: now,
          });
        }
        return;
      }

      const now = new Date();
      const superPreset = DEMO_LOGIN_PRESETS.find(
        (p) => p.role === "super_admin"
      )!;
      const adminPreset = DEMO_LOGIN_PRESETS.find((p) => p.role === "admin")!;
      const residentPreset = DEMO_LOGIN_PRESETS.find(
        (p) => p.role === "resident"
      )!;

      const docs: UserDocument[] = [
        {
          name: "Akash Chaudhary",
          phone: superPreset.phone,
          flatNumber: null,
          role: "super_admin",
          occupancy: "Management",
          status: "active",
          passwordHash: hashPassword(superPreset.password),
          createdAt: now,
          updatedAt: now,
        },
        {
          name: "Main Gate Guard",
          phone: guardPreset.phone,
          flatNumber: null,
          role: "guard",
          occupancy: "Security",
          status: "active",
          passwordHash: hashPassword(guardPreset.password),
          createdAt: now,
          updatedAt: now,
        },
        ...FLAT_NUMBERS.map((flatNo, idx) => {
          const isAdminFlat = idx === 0;
          const phone = isAdminFlat
            ? adminPreset.phone
            : idx === 1
              ? residentPreset.phone
              : `9000000${flatNo}`;
          const rawPassword = isAdminFlat
            ? adminPreset.password
            : residentPreset.password;

          return {
            name: RESIDENT_SEED_NAMES[idx] ?? `Flat ${flatNo} Resident`,
            phone,
            flatNumber: flatNo,
            role: (isAdminFlat ? "admin" : "resident") as UserRole,
            occupancy: (isAdminFlat
              ? "Committee"
              : idx % 4 === 0
                ? "Tenant"
                : "Owner") as OccupancyType,
            status: "active" as UserStatus,
            passwordHash: hashPassword(rawPassword),
            createdAt: now,
            updatedAt: now,
          };
        }),
      ];

      await col.insertMany(docs);
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }

  return seedPromise;
}

export async function listUsers(): Promise<PublicUser[]> {
  await ensureUsersSeeded();
  const col = await getUsersCollection();
  const docs = await col.find({}).toArray();

  const roleOrder: Record<UserRole, number> = {
    super_admin: 0,
    guard: 1,
    admin: 2,
    resident: 3,
  };

  docs.sort((a, b) => {
    if (a.role === "super_admin" && b.role !== "super_admin") return -1;
    if (b.role === "super_admin" && a.role !== "super_admin") return 1;
    if (a.role === "guard" && b.role !== "guard") return -1;
    if (b.role === "guard" && a.role !== "guard") return 1;

    const flatA = a.flatNumber ? Number.parseInt(a.flatNumber, 10) : 9999;
    const flatB = b.flatNumber ? Number.parseInt(b.flatNumber, 10) : 9999;
    if (!Number.isNaN(flatA) && !Number.isNaN(flatB) && flatA !== flatB) {
      return flatA - flatB;
    }

    if (roleOrder[a.role] !== roleOrder[b.role]) {
      return roleOrder[a.role] - roleOrder[b.role];
    }

    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  return docs.map(toPublicUser);
}

export async function findUserById(id: string): Promise<PublicUser | null> {
  if (!ObjectId.isValid(id)) return null;
  await ensureUsersSeeded();
  const col = await getUsersCollection();
  const doc = await col.findOne({ _id: new ObjectId(id) });
  return doc ? toPublicUser(doc) : null;
}

export async function authenticateUser(
  rawPhone: string,
  password: string
): Promise<PublicUser | null> {
  await ensureUsersSeeded();
  const phone = normalizePhone(rawPhone);
  if (!phone || !password) return null;

  const col = await getUsersCollection();
  const doc = await col.findOne({ phone });
  if (!doc || doc.status !== "active") return null;

  const valid = verifyPassword(password, doc.passwordHash);
  if (!valid) return null;

  return toPublicUser(doc);
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await findUserById(userId);
  if (!user || user.status !== "active") return null;
  return user;
}

/**
 * Returns the 4 login presets synced with the current active Super Admin,
 * Admin, sample Resident, and Guard records in MongoDB.
 */
export async function getLoginPresets(): Promise<DemoLoginPreset[]> {
  await ensureUsersSeeded();
  const col = await getUsersCollection();

  const [superAdmin, adminUser, residentUser, guardUser] = await Promise.all([
    col.findOne({ role: "super_admin", status: "active" }),
    col.findOne({ role: "admin", status: "active" }),
    col.findOne(
      { role: "resident", status: "active" },
      { sort: { flatNumber: 1 } }
    ),
    col.findOne({ role: "guard", status: "active" }),
  ]);

  return DEMO_LOGIN_PRESETS.map((preset) => {
    if (preset.role === "super_admin" && superAdmin) {
      return {
        ...preset,
        phone: superAdmin.phone,
        badge: `${superAdmin.name} • Outside 28 Flats`,
      };
    }
    if (preset.role === "admin" && adminUser) {
      return {
        ...preset,
        phone: adminUser.phone,
        flatLabel: adminUser.flatNumber
          ? `Flat ${adminUser.flatNumber}`
          : preset.flatLabel,
        badge: `Flat ${adminUser.flatNumber ?? "—"} • ${adminUser.name}`,
        password:
          adminUser.flatNumber === "101" ? "Admin@123" : "Resident@123",
      };
    }
    if (preset.role === "resident" && residentUser) {
      return {
        ...preset,
        phone: residentUser.phone,
        flatLabel: residentUser.flatNumber
          ? `Flat ${residentUser.flatNumber}`
          : preset.flatLabel,
        badge: `Flat ${residentUser.flatNumber ?? "—"} • ${residentUser.name}`,
      };
    }
    if (preset.role === "guard" && guardUser) {
      return {
        ...preset,
        phone: guardUser.phone,
        badge: `${guardUser.name} • Main Gate`,
      };
    }
    return preset;
  });
}

export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  await ensureUsersSeeded();
  const col = await getUsersCollection();

  const name = input.name.trim();
  const phone = normalizePhone(input.phone);
  const flatNumber = input.flatNumber.trim();
  const role = input.role;
  const occupancy: OccupancyType =
    input.occupancy ?? (role === "admin" ? "Committee" : "Owner");
  const password =
    input.password?.trim() || (role === "admin" ? "Admin@123" : "Resident@123");

  if (!name) {
    throw new Error("Name is required.");
  }
  if (phone.length < 7) {
    throw new Error("Please enter a valid phone number.");
  }
  if (!FLAT_NUMBERS.includes(flatNumber)) {
    throw new Error(
      "Flat number must be between 101–107, 201–207, 301–307, or 401–407."
    );
  }
  if (role !== "admin" && role !== "resident") {
    throw new Error("Role must be Admin or Resident.");
  }
  if (password.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }

  const existingPhone = await col.findOne({ phone });
  if (existingPhone) {
    throw new Error(`A user with phone ${phone} already exists.`);
  }

  const now = new Date();

  // Only 1 of the 28 flats should hold the Admin role at a time.
  if (role === "admin") {
    await col.updateMany(
      { role: "admin" },
      { $set: { role: "resident", updatedAt: now } }
    );
  }

  const doc: UserDocument = {
    name,
    phone,
    flatNumber,
    role,
    occupancy,
    status: "active",
    passwordHash: hashPassword(password),
    createdAt: now,
    updatedAt: now,
  };

  const result = await col.insertOne(doc);
  return toPublicUser({ ...doc, _id: result.insertedId });
}

export async function updateUser(
  id: string,
  updates: UpdateUserInput
): Promise<PublicUser> {
  if (!ObjectId.isValid(id)) {
    throw new Error("Invalid user ID.");
  }
  await ensureUsersSeeded();
  const col = await getUsersCollection();
  const targetId = new ObjectId(id);

  const existing = await col.findOne({ _id: targetId });
  if (!existing) {
    throw new Error("User not found.");
  }
  if (existing.role === "super_admin" || existing.role === "guard") {
    throw new Error("System staff account cannot be modified here.");
  }

  const nextSet: Partial<UserDocument> = {
    updatedAt: new Date(),
  };

  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed) throw new Error("Name cannot be empty.");
    nextSet.name = trimmed;
  }

  if (updates.phone !== undefined) {
    const phone = normalizePhone(updates.phone);
    if (phone.length < 7) throw new Error("Invalid phone number.");
    const conflict = await col.findOne({ phone, _id: { $ne: targetId } });
    if (conflict) throw new Error(`Phone ${phone} is already in use.`);
    nextSet.phone = phone;
  }

  if (updates.flatNumber !== undefined && updates.flatNumber !== null) {
    const flat = updates.flatNumber.trim();
    if (!FLAT_NUMBERS.includes(flat)) {
      throw new Error(
        "Flat number must be between 101–107, 201–207, 301–307, or 401–407."
      );
    }
    nextSet.flatNumber = flat;
  }

  if (updates.occupancy !== undefined) {
    nextSet.occupancy = updates.occupancy;
  }

  if (updates.status !== undefined) {
    nextSet.status = updates.status;
  }

  if (updates.password !== undefined && updates.password.trim() !== "") {
    const trimmedPassword = updates.password.trim();
    if (trimmedPassword.length < 4) {
      throw new Error("Password must be at least 4 characters.");
    }
    nextSet.passwordHash = hashPassword(trimmedPassword);
  }

  if (updates.role !== undefined) {
    if (updates.role !== "admin" && updates.role !== "resident") {
      throw new Error("Role must be Admin or Resident.");
    }
    if (updates.role === "admin") {
      await col.updateMany(
        { role: "admin", _id: { $ne: targetId } },
        { $set: { role: "resident", updatedAt: new Date() } }
      );
    }
    nextSet.role = updates.role;
  }

  await col.updateOne({ _id: targetId }, { $set: nextSet });
  const updated = await col.findOne({ _id: targetId });
  if (!updated) throw new Error("User not found after update.");
  return toPublicUser(updated);
}

export async function deleteUser(id: string, actorId: string): Promise<void> {
  if (!ObjectId.isValid(id)) {
    throw new Error("Invalid user ID.");
  }
  if (id === actorId) {
    throw new Error("You cannot delete your own account.");
  }

  await ensureUsersSeeded();
  const col = await getUsersCollection();
  const targetId = new ObjectId(id);
  const existing = await col.findOne({ _id: targetId });

  if (!existing) {
    throw new Error("User not found.");
  }
  if (existing.role === "super_admin" || existing.role === "guard") {
    throw new Error("System staff account cannot be deleted.");
  }

  await col.deleteOne({ _id: targetId });
}
