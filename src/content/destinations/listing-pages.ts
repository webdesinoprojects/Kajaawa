/**
 * Which of a destination's pages list a tour, an experience or an attraction (decided
 * 16 Dec 2026): any mix of its Tours page, its Things to do page and its Attractions page,
 * ticked in the item's own editor ("Show on").
 *
 * - A tour or experience ticks at least one page. On the Attractions page its rows ("Top
 *   experiences", "Popular tours", "More tours") take only items that tick it; the row's
 *   label still picks which.
 * - An attraction is always on its Attractions page; it can also tick the Tours page and the
 *   Things to do page, whose "Top attractions" row takes only attractions that tick it (the
 *   row's label still picks which).
 *
 * Tours and experiences still store the older `showOn` ("tours" | "things" | "both"), kept in
 * step with `pages` on every read and save, because the live site's older code reads it
 * (TODO.md: remove after deploy). Safe for the browser.
 */
import { z } from "zod";

export const LISTING_PAGES = ["tours", "things", "attractions"] as const;
export type ListingPage = (typeof LISTING_PAGES)[number];
export type OldShowOn = "tours" | "things" | "both";

/** The ticks, in page order, each once. */
export const listingPagesSchema = z
  .array(z.enum(LISTING_PAGES))
  .min(1, "Tick at least one page.")
  .transform((pages) => LISTING_PAGES.filter((p) => pages.includes(p)));

/** The pages an older `showOn` meant (from before 16 Dec 2026). */
export function pagesFromShowOn(showOn: unknown, fallback: "tours" | "things"): ListingPage[] {
  if (showOn === "both") return ["tours", "things"];
  if (showOn === "tours" || showOn === "things") return [showOn];
  return [fallback];
}

/**
 * The older `showOn` for these pages, for the live site's older code. With neither the Tours
 * nor the Things to do page ticked (Attractions page only), the item's usual page: until this
 * work is deployed, the live site lists it there.
 */
export function showOnFromPages(pages: readonly string[], fallback: "tours" | "things"): OldShowOn {
  const tours = pages.includes("tours");
  const things = pages.includes("things");
  return tours && things ? "both" : tours ? "tours" : things ? "things" : fallback;
}

/**
 * Before a tour or experience is checked: one saved before 16 Dec 2026 gets `pages` from its
 * `showOn`, and `showOn` always follows `pages`. `fallback` is the item's usual page (a tour's
 * Tours page, an experience's Things to do page).
 */
export function withListingPages(raw: unknown, fallback: "tours" | "things"): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const item = raw as { pages?: unknown; showOn?: unknown };
  const pages = Array.isArray(item.pages) ? item.pages : pagesFromShowOn(item.showOn, fallback);
  return { ...item, pages, showOn: showOnFromPages(pages.filter((p): p is string => typeof p === "string"), fallback) };
}

/** An attraction's ticks: always its Attractions page, plus any of the other two. */
export const attractionPagesSchema = z
  .array(z.enum(LISTING_PAGES))
  .default(["attractions"])
  .transform((pages) => LISTING_PAGES.filter((p) => p === "attractions" || pages.includes(p)));

/** The labels of the ticks, as the editors show them. */
export const LISTING_PAGE_LABELS: Record<ListingPage, string> = {
  tours: "Tours page",
  things: "Things to do page",
  attractions: "Attractions page",
};
