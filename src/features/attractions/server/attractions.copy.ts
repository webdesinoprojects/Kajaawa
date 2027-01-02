import "server-only";
import { attractionItemSchema, type AttractionItem } from "@/content/attractions/schema";
import { arrange } from "@/features/destinations/arrange";
import { getDb } from "@/server/db/prisma";
import { issueFields } from "../attractions-admin.schema";
import { inDestination } from "./in-destination";

/**
 * The copy of its attractions each destination still stores (16 Dec 2026), for the live
 * site's older code, which reads attractions from inside the destination. This code's
 * website reads the attractions table instead (attractions.read.ts).
 *
 * The copy is a destination's published attractions, in the order its pages show them:
 * `attractionOrder`, with those not arranged yet first, newest first. Rebuilt on every save
 * or publish on Admin → Attractions, and on every destination save (the order may have
 * changed). Remove after this work is deployed (TODO.md). Kept apart from both services, so
 * either can use it without importing the other.
 *
 * The older code needs at least one route stop on each; attractions no longer edit them
 * (16 Dec 2026), so one without gets its place (else its name).
 */
export async function destinationCopy(destinationSlug: string, order: readonly string[]): Promise<AttractionItem[]> {
  const rows = await getDb().attraction.findMany({ where: { ...inDestination(destinationSlug), status: "published" }, select: { slug: true, content: true, createdAt: true } });
  const items: { key: string; createdAt: string; item: AttractionItem }[] = [];
  for (const r of rows) {
    const parsed = attractionItemSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (parsed.success) {
      const item = parsed.data.stops.length ? parsed.data : { ...parsed.data, stops: [parsed.data.place.trim() || parsed.data.name] };
      items.push({ key: r.slug, createdAt: r.createdAt.toISOString(), item });
    }
    else console.error(`[attractions] "${r.slug}" fails the check and is left out of ${destinationSlug}'s copy:`, issueFields(parsed.error));
  }
  return arrange(items, order).map((a) => a.item);
}
