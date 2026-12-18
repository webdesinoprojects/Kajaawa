import type { Destination } from "@/content/destinations/schema";
import type { HubStats } from "./destination-hero";

/**
 * The numbers under a destination page's photos: how many there are, the rating, the
 * day range and the lowest price.
 *
 * - The rating and its count (client decision, 18 Dec 2026) are the average of `reviews`,
 *   the shown reviews that page lists (destinationReviews): so each page's number matches
 *   the reviews under it, and a page with none shows no rating. Rounded to 1 decimal.
 * - "tours" (the destination's own pages): the other three numbers (count, days, price)
 *   come from its tours.
 * - "things" (its Things to do page, 14 Dec 2026): those three come from the things to
 *   do on that page (experiences and one-day tours) only.
 */
export function hubStats({ listings, outings }: Destination, reviews: readonly { rating: number }[], kind: "tours" | "things" = "tours"): HubStats {
  const items = kind === "things" ? outings : listings;
  const average = reviews.length ? Math.round((reviews.reduce((n, r) => n + r.rating, 0) / reviews.length) * 10) / 10 : 0;
  // Items whose duration can't be read are left out of the day range.
  const days = items.flatMap((l) => (l.days === null ? [] : [l.days]));
  const priced = items.filter((l) => l.price.from > 0);
  const cheapest = priced.length ? priced.reduce((a, b) => (b.price.from < a.price.from ? b : a)) : null;
  return {
    kind,
    tours: items.length,
    rating: average,
    reviews: reviews.length,
    minDays: days.length ? Math.min(...days) : 0,
    maxDays: days.length ? Math.max(...days) : 0,
    fromPrice: cheapest?.price.from ?? 0,
    fromUnit: cheapest?.price.unit ?? "",
  };
}

/** Rail card width (phones: most of the screen, so the next card peeks in). */
export const RAIL_ITEM = "w-[60vw] max-w-[16rem] shrink-0 snap-start sm:w-[15.5rem]";
export const RAIL_SIZES = "(min-width: 640px) 480px, 90vw";
