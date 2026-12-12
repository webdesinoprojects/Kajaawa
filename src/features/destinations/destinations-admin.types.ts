/**
 * Destinations as the admin screens see them. Safe for the browser.
 */
import type { DestinationData } from "@/content/destinations/schema";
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
  destination: DestinationData;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** A tour or experience the destination editor can pick. */
export type PickOption = {
  /** For its admin edit page. */
  id: string;
  slug: string;
  title: string;
  draft: boolean;
  /** "6 Days / 5 Nights"; empty when it has none. */
  duration: string;
  /** Whole days read from the duration; null when it can't be read. */
  days: number | null;
};

/** A /cars/ page a cab card can open, with what its card would show. */
export type CabPickOption = {
  /** The cab page's slug. */
  value: string;
  /** Its title (the h1), "(draft)" added for drafts. */
  label: string;
  /** For its admin edit page. */
  id: string;
  draft: boolean;
  /** Its hero photo; null when it has none. */
  image: string | null;
  /** The card price, and where it comes from; null when there is none. */
  fare: { amount: number; from: "fares" | "page" } | null;
  /** The places its trip touches (route, airport or hourly city), from the cab price list. */
  places: string[];
  /** Its kind (the cab page's own, else from Cab fares); null when neither tells. */
  type: string | null;
};
