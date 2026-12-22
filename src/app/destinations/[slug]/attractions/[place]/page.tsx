import type { Metadata } from "next";
import { hasAddressCode } from "@/content/address-codes";
import { AttractionPage, attractionMetadata, listLiveAttractionPairs } from "@/features/attractions/attraction-page";

/**
 * An earlier attraction's page, under its destination: /destinations/meghalaya/attractions/umiam-lake/.
 * Attractions added since 21 Dec 2026 (address with its code) live at /attractions/<address>/
 * (app/attractions/[slug]/page.tsx); src/proxy.ts 301s them there from this shape.
 */

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

/**
 * The whole page is static, and an address that has no fresh copy (one published after
 * the build, or one whose data an admin save just expired) waits for its page to be
 * generated. Without this, Next serves the route's generic shell filled from data
 * captured at build time while it regenerates in the background, so the first visitor
 * after a save sees the old content (see plan.md, 7 Dec 2026, stale content).
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const pairs = (await listLiveAttractionPairs()).filter((p) => !hasAddressCode(p.place, "attraction"));
  // Next needs at least one address to build the route; with none, one that is "not found"
  // (the page answers 404 for it, as the blog routes do; 22 Dec 2026).
  return pairs.length ? pairs.map(({ destination, place }) => ({ slug: destination, place })) : [{ slug: "none-yet", place: "none-yet" }];
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/attractions/[place]">): Promise<Metadata> {
  const { slug, place } = await params;
  return attractionMetadata(slug, place);
}

export default async function DestinationAttractionRoute({ params }: PageProps<"/destinations/[slug]/attractions/[place]">) {
  const { slug, place } = await params;
  return <AttractionPage destinationSlug={slug} place={place} />;
}
