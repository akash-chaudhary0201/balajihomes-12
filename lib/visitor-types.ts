export const VISITOR_TYPES = [
  "Relative/Friend",
  "Zepto",
  "Blinkit",
  "Zomato",
  "Amazon",
  "Flipkart",
  "Meesho",
  "Other",
] as const;

export type VisitorType = (typeof VISITOR_TYPES)[number];

export interface VisitorRecord {
  id: string;
  visitorName: string;
  visitorType: VisitorType;
  flatNumber: string;
  floorNumber: number;
  residentName: string;
  residentPhone: string;
  imageUrl: string | null;
  recordedByName: string;
  createdAt: string;
}
