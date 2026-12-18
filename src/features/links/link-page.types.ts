import type { SearchKind } from "@/features/search/server/search-index";

/**
 * A page the admin can link to by search (client decisions, 17 Dec 2026): in a destination's
 * Explore links and Nearby cards, and an experience's link blocks. Safe for the browser.
 */
export type LinkType = SearchKind | "List";

export type LinkablePage = {
  /** Shown in the results ("Things to do in Shillong"). */
  title: string;
  /** The page's address, as saved in the link ("/things-to-do-in-shillong/"). */
  href: string;
  /** What it is, shown beside the title ("Guide", "Tour", "List"…). */
  type: LinkType;
  /** Extra words that should find it (places, slug words). */
  words: string;
  /**
   * The words a link to it shows on the website, when they differ from `title` (a destination's
   * own list pages: "Meghalaya → Tours" in the admin, "Meghalaya tours" on the site).
   */
  text?: string;
};

/** The quick filters over the search: each one is a group of types. "All" shows everything. */
export const LINK_FILTERS: readonly { label: string; types: readonly LinkType[] }[] = [
  { label: "Tours", types: ["Tour"] },
  { label: "Experiences", types: ["Experience"] },
  { label: "Destinations", types: ["Destination"] },
  { label: "Attractions", types: ["Attraction"] },
  { label: "Cabs", types: ["Cab", "Taxi package"] },
  { label: "Guides", types: ["Guide", "Place"] },
  { label: "Blog", types: ["Blog"] },
  { label: "Lists", types: ["List"] },
];
