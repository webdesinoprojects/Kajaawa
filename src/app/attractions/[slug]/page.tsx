import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasAddressCode } from "@/content/address-codes";
import { AttractionPage, attractionMetadata, destinationOfAttraction, listLiveAttractionPairs } from "@/features/attractions/attraction-page";

/**
 * An attraction added in the client's address style (21 Dec 2026): /attractions/red-fort-a101/.
 * The same page as the earlier ones under their destination; its destination comes from the
 * attraction itself. Only addresses with the attraction code are served here (src/proxy.ts
 * answers 404 for any other).
 */

/** Built from its address alone, prerendered per address (see the earlier attraction route). */
export const instant = false;

/** Static; an address with no fresh copy waits for its page (see the earlier attraction route). */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const pairs = await listLiveAttractionPairs();
  const coded = pairs.filter((p) => hasAddressCode(p.place, "attraction"));
  // Next needs at least one address to build; until a new attraction is published, an earlier
  // one stands in (never reachable: the proxy answers 404 for it here).
  // With none at all, a made-up address that is "not found" (22 Dec 2026).
  const built = coded.length ? coded : pairs.slice(0, 1);
  return built.length ? built.map(({ place }) => ({ slug: place })) : [{ slug: "none-yet" }];
}

export async function generateMetadata({ params }: PageProps<"/attractions/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const destination = await destinationOfAttraction(slug);
  return destination ? attractionMetadata(destination, slug) : {};
}

export default async function AttractionRoute({ params }: PageProps<"/attractions/[slug]">) {
  const { slug } = await params;
  const destination = await destinationOfAttraction(slug);
  if (!destination) notFound();
  return <AttractionPage destinationSlug={destination} place={slug} />;
}
