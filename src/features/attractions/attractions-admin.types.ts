/**
 * Attractions as the admin screens see them. Safe for the browser.
 */
import type { Attraction } from "@/content/attractions/schema";
import type { AdminAttractionStatus } from "./attractions-admin.schema";

/** One row of the admin list. */
export type AdminAttractionRow = {
  id: string;
  slug: string;
  name: string;
  place: string;
  /** Its destination's address and name. */
  destination: { slug: string; name: string };
  status: AdminAttractionStatus;
  /** The cover photo's address, for the thumbnail. */
  image: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** One attraction, for the edit screen. */
export type AdminAttraction = {
  id: string;
  slug: string;
  status: AdminAttractionStatus;
  attraction: Attraction;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  /** Who added it: "Edit own" staff may change only their own. null = older or imported. */
  createdById: string | null;
};
