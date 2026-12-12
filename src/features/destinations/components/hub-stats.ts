import type { Destination } from "@/content/destinations/schema";
import type { HubStats } from "./destination-hero";

/** The destination's numbers: tour count, review-weighted rating, day range, lowest price. */
export function hubStats({ listings }: Destination): HubStats {
  const reviews = listings.reduce((n, l) => n + l.rating.count, 0);
  const weighted = reviews ? listings.reduce((n, l) => n + l.rating.average * l.rating.count, 0) / reviews : 0;
  // Tours whose duration can't be read are left out of the day range.
  const days = listings.flatMap((l) => (l.days === null ? [] : [l.days]));
  const priced = listings.filter((l) => l.price.from > 0);
  const cheapest = priced.length ? priced.reduce((a, b) => (b.price.from < a.price.from ? b : a)) : null;
  return {
    tours: listings.length,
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
