import { isCodedDestination } from "@/content/destinations/slugs";
import { listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";

/**
 * The Things to do page of a destination made in the client's address style (21 Dec 2026):
 * /destinations/delhi-d101/things-to-do/. The same page as /destinations/<slug>/experiences/, which the
 * earlier destinations keep (content/destinations/slugs.ts, sectionFolder). src/proxy.ts answers
 * 404 here for an earlier destination, and 301s a new one's /experiences/ address here.
 */
export { default, generateMetadata } from "../experiences/page";

/** Built from its address alone, prerendered per address (see the experiences page). */
export const instant = false;

/** Static; an address with no fresh copy waits for its page (see the experiences page). */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const slugs = await listLiveDestinationSlugs();
  const coded = slugs.filter(isCodedDestination);
  // Next needs at least one address to build; until a new destination is published, an earlier
  // one stands in (never reachable: the proxy answers 404 for it here), and with none at all a
  // made-up one, "not found" (22 Dec 2026).
  const built = coded.length ? coded : slugs.slice(0, 1);
  return (built.length ? built : ["none-yet"]).map((slug) => ({ slug }));
}
