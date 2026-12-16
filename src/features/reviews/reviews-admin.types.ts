/**
 * Reviews as the admin screens see them. Safe for the browser.
 */
import type { Review } from "@/content/reviews/schema";

/** One review, for the list and its edit screen. */
export type AdminReview = Review & {
  id: string;
  /** What it is about, in words: "Tour · Camping at Dawki", "General · Meghalaya". */
  about: string;
  /** Send back on save; a save is refused if the review changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** One choice in the form's pickers: an address and its name ("(draft)" marked). */
export type ReviewChoice = { value: string; label: string };

/** What the form offers: the tours, experiences and destinations a review can be about. */
export type ReviewFormOptions = { tours: ReviewChoice[]; experiences: ReviewChoice[]; destinations: ReviewChoice[] };
