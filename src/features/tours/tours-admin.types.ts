/**
 * Tours as the admin screens see them. Safe for the browser.
 */
import type { Tour } from "@/content/tours/schema";
import type { AdminTourStatus } from "./tours-admin.schema";

/** One row of the admin list. */
export type AdminTourRow = {
  id: string;
  slug: string;
  title: string;
  status: AdminTourStatus;
  /** "5 Days / 4 Nights", or empty. */
  duration: string;
  /** The first price as text ("38,750"), or empty. */
  price: string;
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
  tour: Tour;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** A tour the editor can pick as a suggestion (drafts too). */
export type TourOption = { value: string; label: string };
