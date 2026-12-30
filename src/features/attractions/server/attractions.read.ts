import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { attractionItemSchema, attractionSchema, type Attraction, type AttractionItem } from "@/content/attractions/schema";
import { arrange } from "@/features/destinations/arrange";
import { getDb } from "@/server/db/prisma";
import { issueFields } from "../attractions-admin.schema";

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

/** Every published attraction's address, by destination: for the menu, search and the 404 check. */
export async function liveAttractionSlugs(): Promise<Map<string, string[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag(ATTRACTIONS_TAG);
  const rows = await getDb().attraction.findMany({ where: { status: "published" }, select: { slug: true, destinationSlug: true }, orderBy: { slug: "asc" } });
  const map = new Map<string, string[]>();
  for (const r of rows) map.set(r.destinationSlug, [...(map.get(r.destinationSlug) ?? []), r.slug]);
  return map;
}

async function publishedOf(destinationSlug: string): Promise<Published[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(ATTRACTIONS_TAG);
  const rows = await getDb().attraction.findMany({
    where: { destinationSlug, status: "published" },
    select: { slug: true, content: true, createdAt: true },
  });
  return rows.flatMap((r) => {
    const parsed = attractionSchema.safeParse({ ...(r.content as object), slug: r.slug, destination: destinationSlug });
    if (!parsed.success) {
      // Saved data is checked on every save, so this means someone edited the database by hand.
      console.error(`[attractions] "${r.slug}" fails the attraction check and is hidden:`, issueFields(parsed.error));
      return [];
    }
    // The destination's pages use the attraction as a destination stored it (no destination or seo).
    const item = attractionItemSchema.parse(parsed.data);
    return [{ item, seo: parsed.data.seo, ...(parsed.data.visitTitle && { visitTitle: parsed.data.visitTitle }), visitOrder: parsed.data.visitOrder, added: parsed.data.added, createdAt: r.createdAt.toISOString() }];
  });
}
