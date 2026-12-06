import "server-only";
import type { Destination } from "@/content/destinations/schema";

/**
 * Checks that a destination only points at pages that exist, before it is saved
 * (the import script now, the admin later). Returns field errors keyed by path,
 * e.g. { "listings.3.experience": "…" }, the same shape the admin form shows; empty
 * when everything is fine.
 *
 *  - Every tour listing opens an experience page: `listings[].experience` must be an
 *    experience that exists (a draft is fine: the website simply leaves that listing
 *    out until it is published).
 *  - Every cab card opens a cab page: `cabs[].slug` must be one of the /cars/ pages.
 *
 * On the website these are never errors: a listing or cab card whose page is missing
 * is just left out (destinations.service.ts), so a card never leads to a 404.
 */
export function checkDestinationReferences(
  destination: Pick<Destination, "listings" | "cabs">,
  known: { experiences: ReadonlySet<string>; cabs: ReadonlySet<string> },
): Record<string, string> {
  const errors: Record<string, string> = {};
  destination.listings.forEach((l, i) => {
    if (!known.experiences.has(l.experience)) errors[`listings.${i}.experience`] = `No experience with the address "${l.experience}".`;
  });
  destination.cabs.forEach((c, i) => {
    if (!known.cabs.has(c.slug)) errors[`cabs.${i}.slug`] = `No cab page at /cars/${c.slug}/.`;
  });
  return errors;
}
