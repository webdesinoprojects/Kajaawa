/**
 * Destinations as the admin screens see them. Safe for the browser.
 */
import type { Destination } from "@/content/destinations/schema";
import type { AdminDestinationStatus } from "./destinations-admin.schema";

/** One row of the admin list. */
export type AdminDestinationRow = {
  id: string;
  slug: string;
  name: string;
  status: AdminDestinationStatus;
  listingCount: number;
  attractionCount: number;
  updatedAt: string;
  updatedBy: string | null;
};

/** One destination, for the edit screen. */
export type AdminDestination = {
  id: string;
  slug: string;
  status: AdminDestinationStatus;
  destination: Destination;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};
