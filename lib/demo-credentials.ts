export type UserRole = "super_admin" | "admin" | "resident" | "guard";

export type UserStatus = "active" | "inactive";

export type OccupancyType =
  | "Management"
  | "Owner"
  | "Tenant"
  | "Committee"
  | "Security";

export interface PublicUser {
  id: string;
  name: string;
  phone: string;
  flatNumber: string | null;
  role: UserRole;
  occupancy: OccupancyType;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DemoLoginPreset {
  role: UserRole;
  label: string;
  badge: string;
  description: string;
  flatLabel: string;
  phone: string;
  password: string;
}

export const TOTAL_FLOORS = 4;
export const FLATS_PER_FLOOR = 7;
export const TOTAL_FLATS = TOTAL_FLOORS * FLATS_PER_FLOOR; // 28

export const FLOORS = Array.from({ length: TOTAL_FLOORS }, (_, floorIdx) => {
  const floorNumber = floorIdx + 1;
  const flats = Array.from({ length: FLATS_PER_FLOOR }, (_, unitIdx) =>
    String(floorNumber * 100 + (unitIdx + 1))
  );
  return {
    floorNumber,
    label: `Floor ${floorNumber}`,
    flats,
  };
});

export const FLAT_NUMBERS: string[] = FLOORS.flatMap((floor) => floor.flats);

export function getFloorFromFlat(flatNumber: string | null): number | null {
  if (!flatNumber) return null;
  const num = Number.parseInt(flatNumber, 10);
  if (Number.isNaN(num) || num < 100) return null;
  return Math.floor(num / 100);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  resident: "Resident",
  guard: "Guard",
};

/**
 * Hardcoded login presets for the 4 roles so phone and password stay pre-filled
 * on the login form during initial setup and testing.
 */
export const DEMO_LOGIN_PRESETS: DemoLoginPreset[] = [
  {
    role: "super_admin",
    label: "Super Admin",
    badge: "Outside 28 Flats",
    description: "Building owner / master access — can create & manage all users",
    flatLabel: "Building HQ (Non-Flat)",
    phone: "9000000001",
    password: "Super@123",
  },
  {
    role: "admin",
    label: "Admin",
    badge: "Flat 101 of 28",
    description: "Society committee admin — manages maintenance & expenses",
    flatLabel: "Flat 101",
    phone: "9000000101",
    password: "Admin@123",
  },
  {
    role: "resident",
    label: "Resident",
    badge: "Flat 102 of 28",
    description: "Apartment resident — views own flat profile & reports",
    flatLabel: "Flat 102",
    phone: "9000000102",
    password: "Resident@123",
  },
  {
    role: "guard",
    label: "Guard",
    badge: "Main Gate Security",
    description: "Gate security guard — visitor management access (coming next)",
    flatLabel: "Main Gate (Security)",
    phone: "9000000002",
    password: "Guard@123",
  },
];
