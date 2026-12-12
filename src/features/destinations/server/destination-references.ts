import "server-only";
import type { DestinationData } from "@/content/destinations/schema";

/**
 * Checks that a destination only points at pages that exist, before it is saved
 * (the admin and the import script). Returns field errors keyed by path, e.g.
 * { "tours.3.slug": "…" }, the same shape the admin form shows; empty when
 * everything is fine.
 *
 *  - Every picked tour must be a tour in the Tours section.
 *  - Every picked thing to do must be an experience, or a tour, that exists.
 *  - Every cab card opens a cab page: `cabs[].slug` must be one of the /cars/ pages.
 *
 * Drafts are fine: the website simply leaves that card out until it is published
 * (destinations.service.ts), so a card never leads to a 404.
 */
export function checkDestinationReferences(
  destination: Pick<DestinationData, "tours" | "things" | "cabs">,
  known: { tours: ReadonlySet<string>; experiences: ReadonlySet<string>; cabs: ReadonlySet<string> },
): Record<string, string> {
  const errors: Record<string, string> = {};
  destination.tours.forEach((t, i) => {
    if (!known.tours.has(t.slug)) errors[`tours.${i}.slug`] = `No tour with the address "${t.slug}".`;
  });
  destination.things.forEach((t, i) => {
    const ok = t.kind === "tour" ? known.tours.has(t.slug) : known.experiences.has(t.slug);
    if (!ok) errors[`things.${i}.slug`] = `No ${t.kind} with the address "${t.slug}".`;
  });
  destination.cabs.forEach((c, i) => {
    if (!known.cabs.has(c.slug)) errors[`cabs.${i}.slug`] = `No cab page at /cars/${c.slug}/.`;
  });
  return errors;
}
