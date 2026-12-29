/**
 * Tours as the admin screens see them. Safe for the browser.
 */
import type { TourType, UnifiedTour } from "@/content/tours/unified-schema";
import type { AdminTourStatus } from "./tours-admin.schema";

/** One row of the admin list. */
export type AdminTourRow = {
  id: string;
  slug: string;
  title: string;
  status: AdminTourStatus;
  /** Tour or experience (18 Dec 2026). */
  type: TourType;
  /** Type "Both" (20 Dec 2026): under both filters, tagged Tour & Experience. */
  both: boolean;
  /** "5 Days / 4 Nights", or empty. */
  duration: string;
  /** The first price as text ("38,750"), or empty. */
  price: string;
  /** Its destinations and themes, by name. */
  tags: string[];
  /** Place on the /tours/ list, smallest first. */
  sortOrder: number;
  updatedAt: string;
  updatedBy: string | null;
};

/** One tour, for the edit screen. */
export type AdminTour = {
  id: string;
  slug: string;
  status: AdminTourStatus;
  sortOrder: number;
  tour: UnifiedTour;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  /** Who added it: "Edit own" staff may change only their own. null = older or imported. */
  createdById: string | null;
};

/** A tour the editor can pick as a suggestion (drafts too). */
export type TourOption = { value: string; label: string };
