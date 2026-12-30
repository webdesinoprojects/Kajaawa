import type { Slots } from "@/content/sections/placement";

/**
 * The gaps for added sections on a destination's pages (30 Dec 2026), in each page's own order. Each is after
 * the form section it is named for; two parts that share one band or box on the page have one gap, after the second.
 */
const shared = (p: string) => [`${p}-faqs`, `${p}-nearby`, `${p}-why`, `${p}-links`];
export const DESTINATION_SLOTS = {
  main: { order: ["hero", "statement", "ways", "top-tours", "places", "things-row", "info", "main-post-guides", "guides", "cabs-row", "reviews", "faqs", "nearby", "why", "links"], rest: "links" },
  tours: { order: ["tp-photo", "tp-popular", "interlude", "tp-things", "tp-attractions", "tp-reviews", "tp-info", "tp-post-guides", "tp-guides", "tp-recommended", ...shared("tp")], rest: "tp-links" },
  things: { order: ["th-photo", "things-top", "th-interlude", "th-popular", "th-attractions", "th-reviews", "th-post-guides", "th-info", "th-guides", "things-recommended", ...shared("th")], rest: "th-links" },
  attractions: { order: ["ap-photo", "ap-things", "ap-popular", "attractions", "ap-post-guides", "ap-reviews", "ap-info", "ap-guides", "ap-more-tours", ...shared("ap")], rest: "ap-links" },
  cabs: { order: ["cp-photo", "cp-book", "cabs", "cp-transfers", "cp-reviews", ...shared("cp")], rest: "cp-links" },
} satisfies Record<string, Slots>;
/** A theme page's: above and below its cards, after the reviews, after the questions. */
export const THEME_PAGE_SLOTS: Slots = { order: ["top", "list", "reviews", "faqs"], rest: "faqs" };
