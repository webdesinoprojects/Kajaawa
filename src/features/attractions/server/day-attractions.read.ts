import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { attractionPath } from "@/content/destinations/slugs";
import { DESTINATIONS_TAG } from "@/features/destinations/server/destinations.service";
import { getDb } from "@/server/db/prisma";
import type { DayAttraction } from "../day-attraction.types";
import { ATTRACTIONS_TAG, liveAttractionHomes } from "./attractions.read";

/**
 * What tour and experience pages read for "Attractions on this day" (client decisions, 16 Dec
 * 2026): the picked attractions whose page is live, by slug, with their name and address. A
 * draft attraction, or one whose destinations are all drafts, is left out, so the day shows no link
 * to a missing page; it appears once published. Cached ("use cache"), tagged `attractions` and
 * `destinations`: every save, publish or unpublish of either expires it.
 */
export async function dayAttractionLinks(slugs: readonly string[]): Promise<Record<string, DayAttraction>> {
  "use cache";
  cacheLife("hours");
  cacheTag(ATTRACTIONS_TAG, DESTINATIONS_TAG);
  const wanted = [...new Set(slugs)].sort();
  if (!wanted.length) return {};
  const [rows, homes] = await Promise.all([getDb().attraction.findMany({ where: { slug: { in: wanted }, status: "published" }, select: { slug: true, name: true } }), liveAttractionHomes()]);
  const out: Record<string, DayAttraction> = {};
  for (const r of rows) {
    const home = homes.get(r.slug);
    if (home) out[r.slug] = { name: r.name || r.slug, href: attractionPath(home, r.slug) };
  }
  return out;
}
