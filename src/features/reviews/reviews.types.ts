/**
 * A review as a destination page's reviews band shows it. Safe for the browser.
 */
export type HubReview = {
  /** Unique on the page. */
  id: string;
  name: string;
  /** Where they are from; empty when not known. */
  from: string;
  /** YYYY-MM-DD; empty when not known (the old site's reviews). */
  date: string;
  rating: number;
  text: string;
  /** The tour or experience it is about, opening its page; absent for a general review. */
  tour?: { title: string; href: string };
};
