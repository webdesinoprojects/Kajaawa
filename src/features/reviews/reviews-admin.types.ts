/**
 * Reviews as the admin screens see them. Safe for the browser.
 */
import type { Review } from "@/content/reviews/schema";

/** One review, for the list and its edit screen. */
export type AdminReview = Review & {
  id: string;
  /** What it is about, in words: "Tour · Camping at Dawki", "Cab page · Shillong to Dawki Cabs", "General · Meghalaya". */
  about: string;
  /** Send back on save; a save is refused if the review changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  /** Who added it: "Edit own" staff may change only their own. null = older or imported. */
  createdById: string | null;
};

/** One choice in the form's pickers: an address and its name ("(draft)" marked). */
export type ReviewChoice = { value: string; label: string };

/** What the form offers: the tours, experiences, cab pages, taxi packages and destinations a review can be about. */
export type ReviewFormOptions = { tours: ReviewChoice[]; experiences: ReviewChoice[]; cabs: ReviewChoice[]; taxis: ReviewChoice[]; destinations: ReviewChoice[] };
