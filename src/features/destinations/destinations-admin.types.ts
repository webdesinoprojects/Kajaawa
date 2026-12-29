/**
 * Destinations as the admin screens see them. Safe for the browser.
 */
import type { ListingPage } from "@/content/destinations/listing-pages";
import type { DestinationData } from "@/content/destinations/schema";
import type { AdminDestinationStatus } from "./destinations-admin.schema";

/** One row of the admin list. */
export type AdminDestinationRow = {
  id: string;
  slug: string;
  name: string;
  status: AdminDestinationStatus;
  /** Published tours that tick this destination. */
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
  /** Who added it: "Edit own" staff may change only their own. null = older or imported. */
  createdById: string | null;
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
  /** Its label ids (Admin → Labels), to count what each section will show. */
  labels: string[];
  /** The destinations it ticks ("Where this shows"): the lists it is on. */
  destinations: string[];
  /** Which pages of those destinations list it (its "Show on" ticks, 16 Dec 2026). */
  pages: ListingPage[];
  /** When it was added (ISO), for the order of items not arranged yet. */
  createdAt: string;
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
  /** The places its trip touches (route, airport or hourly city), from the cab price list: shown as information. */
  places: string[];
  /** The destinations (by address) it ticks: those whose Cabs page lists it (17 Dec 2026). */
  destinations: string[];
  /** Its trip types' names (the page's ticks from the Trip types list, Admin → Themes). */
  types: string[];
};
