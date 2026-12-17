import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { attractionPath } from "@/content/destinations/slugs";
import { DESTINATIONS_TAG } from "@/features/destinations/server/destinations.service";
import { getDb } from "@/server/db/prisma";
import type { DayAttraction } from "../day-attraction.types";
import { ATTRACTIONS_TAG } from "./attractions.read";

/**
 * What tour and experience pages read for "Attractions on this day" (client decisions, 16 Dec
 * 2026): the picked attractions whose page is live, by slug, with their name and address. A
 * draft attraction, or one whose destination is a draft, is left out, so the day shows no link
 * to a missing page; it appears once published. Cached ("use cache"), tagged `attractions` and
 * `destinations`: every save, publish or unpublish of either expires it.
 */
export async function dayAttractionLinks(slugs: readonly string[]): Promise<Record<string, DayAttraction>> {
  "use cache";
  cacheLife("hours");
  cacheTag(ATTRACTIONS_TAG, DESTINATIONS_TAG);
  const wanted = [...new Set(slugs)].sort();
  if (!wanted.length) return {};
  const db = getDb();
  const rows = await db.attraction.findMany({ where: { slug: { in: wanted }, status: "published" }, select: { slug: true, name: true, destinationSlug: true } });
  const live = new Set(
    (await db.destination.findMany({ where: { slug: { in: [...new Set(rows.map((r) => r.destinationSlug))] }, status: "published" }, select: { slug: true } })).map((d) => d.slug),
  );
  const out: Record<string, DayAttraction> = {};
  for (const r of rows) if (live.has(r.destinationSlug)) out[r.slug] = { name: r.name || r.slug, href: attractionPath(r.destinationSlug, r.slug) };
  return out;
}
