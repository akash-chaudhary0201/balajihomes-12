export const FAMILY_RELATIONS = [
  "Spouse",
  "Son",
  "Daughter",
  "Father",
  "Mother",
  "Brother",
  "Sister",
  "Grandparent",
  "Other",
] as const;

export type FamilyRelation = (typeof FAMILY_RELATIONS)[number];

export const VEHICLE_TYPES = [
  "Car",
  "Bike / Scooter",
  "EV / Other",
] as const;

export type VehicleType = (typeof VEHICLE_TYPES)[number];

export interface FamilyMember {
  id: string;
  name: string;
  relation: FamilyRelation;
  age: string;
  phone: string;
  occupation: string;
  createdAt: string;
}

export interface VehicleRecord {
  id: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  model: string;
  color: string;
  parkingSlot: string;
  createdAt: string;
}

export interface FlatProfile {
  flatNumber: string;
  floorNumber: number;
  ownerName: string;
  ownerPhone: string;
  familyMembers: FamilyMember[];
  familyVisible: boolean;
  vehicles: VehicleRecord[];
  updatedAt: string | null;
}
