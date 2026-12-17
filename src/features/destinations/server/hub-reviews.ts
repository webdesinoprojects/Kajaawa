import "server-only";
import type { Destination } from "@/content/destinations/schema";
import { packagePath } from "@/features/cab-booking/search";
import { cabsForDestination } from "@/features/cab-booking/cab-places";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { getCabHubReviews, getHubReviews } from "@/features/reviews/server/reviews.service";
import { getHubCabs } from "./destinations.service";
import type { HubReview } from "@/features/reviews/reviews.types";

/**
 * Which reviews a destination page shows (decided 15 Dec 2026), from Admin → Reviews:
 * - "all" (main and Attractions pages): every tour and experience that ticks it;
 * - "tours" (Tours page and its theme pages): the items its Tours page lists;
 * - "things" (Things to do page): the items its Things to do page lists;
 * each plus the general reviews that tick the destination.
 */
export function destinationReviews(destination: Destination, page: "all" | "tours" | "things"): Promise<HubReview[]> {
  const lists = page === "tours" ? [destination.listings] : page === "things" ? [destination.outings] : [destination.listings, destination.outings];
  const items = new Map(lists.flat().map((l) => [l.id, { kind: l.kind, slug: l.slug, title: l.title, href: l.href }]));
  return getHubReviews(destination.slug, [...items.values()].sort((a, b) => `${a.kind}:${a.slug}`.localeCompare(`${b.kind}:${b.slug}`)));
}

/**
 * The Cabs page's reviews (decided 17 Dec 2026): only those of the cab pages and taxi
 * packages that tick the destination, so none until someone adds one in Admin → Reviews, and
 * then the page's band is left out. Never the tour, experience or general reviews.
 */
export async function destinationCabReviews(destination: Destination): Promise<HubReview[]> {
  const [cabs, fares] = await Promise.all([getHubCabs(destination), getCabFares()]);
  const packages = cabsForDestination(fares.catalog, destination.slug).packages;
  return getCabHubReviews([
    ...cabs.map((c) => ({ kind: "cab" as const, slug: c.slug, title: c.title, href: c.href })),
    ...packages.map((p) => ({ kind: "taxi" as const, slug: p.slug, title: p.title, href: packagePath(p.slug) })),
  ]);
}
