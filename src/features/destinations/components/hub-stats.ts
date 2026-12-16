import type { Destination } from "@/content/destinations/schema";
import type { HubStats } from "./destination-hero";

/**
 * The numbers under a destination page's photos: how many there are, the rating, the
 * day range and the lowest price.
 *
 * - The rating and its number of ratings (decided 14 Dec 2026, widened 15 Dec 2026) always
 *   cover the destination's tours AND its things to do together, each one's typed rating
 *   weighted by its number of ratings, a tour on both pages counted once. So the Overview,
 *   Tours, Things to do and Attractions pages show the same total.
 * - "tours" (the destination's own pages): the other three numbers (count, days, price)
 *   come from its tours.
 * - "things" (its Things to do page, 14 Dec 2026): those three come from the things to
 *   do on that page (experiences and one-day tours) only.
 */
export function hubStats({ listings, outings }: Destination, kind: "tours" | "things" = "tours"): HubStats {
  const items = kind === "things" ? outings : listings;
  const rated = [...listings, ...outings].filter((l, i, all) => all.findIndex((m) => m.id === l.id) === i);
  const reviews = rated.reduce((n, l) => n + l.rating.count, 0);
  const weighted = reviews ? rated.reduce((n, l) => n + l.rating.average * l.rating.count, 0) / reviews : 0;
  // Items whose duration can't be read are left out of the day range.
  const days = items.flatMap((l) => (l.days === null ? [] : [l.days]));
  const priced = items.filter((l) => l.price.from > 0);
  const cheapest = priced.length ? priced.reduce((a, b) => (b.price.from < a.price.from ? b : a)) : null;
  return {
    kind,
    tours: items.length,
    rating: weighted,
    reviews,
    minDays: days.length ? Math.min(...days) : 0,
    maxDays: days.length ? Math.max(...days) : 0,
    fromPrice: cheapest?.price.from ?? 0,
    fromUnit: cheapest?.price.unit ?? "",
  };
}

/** Rail card width (phones: most of the screen, so the next card peeks in). */
export const RAIL_ITEM = "w-[60vw] max-w-[16rem] shrink-0 snap-start sm:w-[15.5rem]";
export const RAIL_SIZES = "(min-width: 640px) 480px, 90vw";
