import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { hasAddressCode } from "@/content/address-codes";
import { attractionItemSchema, attractionSchema, storedAttraction, type Attraction, type AttractionItem } from "@/content/attractions/schema";
import { arrange } from "@/features/destinations/arrange";
import { getDb } from "@/server/db/prisma";
import { issueFields } from "../attractions-admin.schema";
import { inDestination } from "./in-destination";

/**
 * What the website reads of attractions (16 Dec 2026): their own records in the
 * `attractions` table, published only. Kept apart from attractions.service.ts (the admin),
 * so the destinations code can read attractions without importing back into itself.
 *
 * Reads are cached ("use cache") and tagged `attractions`; every admin save of a published
 * attraction, and every publish or unpublish, expires the tag.
 */

/** Cache tag on every website read of attractions. */
export const ATTRACTIONS_TAG = "attractions";

/** A published attraction as the destination's pages use it, with when it was added (for the order). */
type Published = { item: AttractionItem; seo: Attraction["seo"]; visitTitle?: string; visitOrder: string[]; added: Attraction["added"]; createdAt: string };

/**
 * A destination's published attractions, every one that passes the check, in the order
 * arranged on the destination (`attractionOrder`): those not arranged yet come first,
 * newest first (as tours, decided 16 Dec 2026).
 */
export async function publishedAttractionsOf(destinationSlug: string, order: readonly string[]): Promise<AttractionItem[]> {
  const all = await publishedOf(destinationSlug);
  return arrange(
    all.map((a) => ({ key: a.item.slug, createdAt: a.createdAt, item: a.item })),
    order,
  ).map((a) => a.item);
}

/** One published attraction's Google texts and share photo, as typed (empty = automatic). */
export async function attractionSeo(destinationSlug: string, slug: string): Promise<Attraction["seo"]> {
  return (await publishedOf(destinationSlug)).find((a) => a.item.slug === slug)?.seo ?? {};
}

/** The sections staff added on one published attraction's page (30 Dec 2026). */
export async function attractionAdded(destinationSlug: string, slug: string): Promise<Attraction["added"]> {
  return (await publishedOf(destinationSlug)).find((a) => a.item.slug === slug)?.added ?? [];
}

/** One published attraction's custom title (empty = automatic) and order for "Tours and experiences that visit …". */
export async function attractionVisit(destinationSlug: string, slug: string): Promise<{ title?: string; order: string[] }> {
  const found = (await publishedOf(destinationSlug)).find((a) => a.item.slug === slug);
  return { ...(found?.visitTitle && { title: found.visitTitle }), order: found?.visitOrder ?? [] };
}

/** DESTINATIONS_TAG (destinations.service.ts, which imports this file). */
const DESTINATIONS = "destinations";

/**
 * The destination each published attraction's page belongs to, by attraction address: its main one.
 * While that one isn't published, another published one it ticks; an earlier attraction (main
 * destination in its address) then has no page and is left out.
 */
export async function liveAttractionHomes(): Promise<Map<string, string>> {
  "use cache";
  cacheLife("hours");
  cacheTag(ATTRACTIONS_TAG, DESTINATIONS);
  const db = getDb();
  const [rows, destinations] = await Promise.all([
    db.attraction.findMany({ where: { status: "published" }, select: { slug: true, destinationSlug: true, content: true }, orderBy: { slug: "asc" } }),
    db.destination.findMany({ where: { status: "published" }, select: { slug: true } }),
  ]);
  const live = new Set(destinations.map((d) => d.slug));
  const homes = new Map<string, string>();
  for (const r of rows) {
    const others = hasAddressCode(r.slug, "attraction") ? (storedAttraction(r).destinations as string[]) : [];
    const home = [r.destinationSlug, ...others].find((d) => live.has(d));
    if (home) homes.set(r.slug, home);
  }
  return homes;
}

/** Every published attraction's address, by the destination its page belongs to (each once): for the sitemap and the 404 check. */
export async function liveAttractionSlugs(): Promise<Map<string, string[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag(ATTRACTIONS_TAG, DESTINATIONS);
  const map = new Map<string, string[]>();
  for (const [slug, home] of await liveAttractionHomes()) map.set(home, [...(map.get(home) ?? []), slug]);
  return map;
}

async function publishedOf(destinationSlug: string): Promise<Published[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(ATTRACTIONS_TAG, DESTINATIONS);
  const [rows, homes] = await Promise.all([
    getDb().attraction.findMany({ where: { ...inDestination(destinationSlug), status: "published" }, select: { slug: true, destinationSlug: true, content: true, createdAt: true } }),
    liveAttractionHomes(),
  ]);
  return rows.flatMap((r) => {
    // No page to link to (see liveAttractionHomes); its own destination's preview still shows it.
    const home = homes.get(r.slug) ?? (r.destinationSlug === destinationSlug ? destinationSlug : null);
    if (!home) return [];
    const parsed = attractionSchema.safeParse(storedAttraction(r));
    if (!parsed.success) {
      // Saved data is checked on every save, so this means someone edited the database by hand.
      console.error(`[attractions] "${r.slug}" fails the attraction check and is hidden:`, issueFields(parsed.error));
      return [];
    }
    // The destination's pages use the attraction as a destination stored it (no destination or seo).
    const item = { ...attractionItemSchema.parse(parsed.data), home };
    return [{ item, seo: parsed.data.seo, ...(parsed.data.visitTitle && { visitTitle: parsed.data.visitTitle }), visitOrder: parsed.data.visitOrder, added: parsed.data.added, createdAt: r.createdAt.toISOString() }];
  });
}
