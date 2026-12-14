import "server-only";
import type { DestinationData } from "@/content/destinations/schema";

/**
 * Checks that a destination only points at pages that exist, before it is saved
 * (the admin and the import script). Returns field errors keyed by path, e.g.
 * { "tours.3.slug": "…" }, the same shape the admin form shows; empty when
 * everything is fine.
 *
 *  - Every cab card opens a cab page: `cabs[].slug` must be one of the /cars/ pages.
 *
 * Tours and experiences are no longer picked here: each one ticks its destinations
 * (14 Dec 2026), and the Tours / Things to do order lists name only those, skipping any
 * that are gone. Drafts are fine: the website leaves a card out until it is published.
 */
export function checkDestinationReferences(
  destination: Pick<DestinationData, "cabs">,
  known: { cabs: ReadonlySet<string> },
): Record<string, string> {
  const errors: Record<string, string> = {};
  destination.cabs.forEach((c, i) => {
    if (!known.cabs.has(c.slug)) errors[`cabs.${i}.slug`] = `No cab page at /cars/${c.slug}/.`;
  });
  return errors;
}
