import "server-only";
import { attractionItemSchema, storedAttraction } from "@/content/attractions/schema";
import { experienceSchema } from "@/content/experiences/schema";
import { unifiedTourSchema } from "@/content/tours/unified-schema";
import { getDb } from "@/server/db/prisma";
import type { RowChoice } from "../row-choice.types";

/**
 * What the Attractions page tab's three rows can pick by search (client decisions, 21 Dec 2026):
 * every published tour and experience ("tour:<address>") and every published attraction
 * ("attraction:<address>"), A–Z, with the destinations each belongs to (for the Destination
 * filter) and every destination's name. Only published ones: a draft can't be picked. No
 * permission check: the editor's page has already checked destinations:view.
 */
export async function attractionRowChoices(): Promise<{ choices: RowChoice[]; destinations: { value: string; label: string }[] }> {
  const db = getDb();
  const published = { status: "published" as const };
  const [tours, experiences, attractions, destinations] = await Promise.all([
    db.tour.findMany({ where: published, select: { slug: true, content: true } }),
    // Experiences not moved into the tour list yet (18 Dec 2026).
    db.experience.findMany({ where: published, select: { slug: true, content: true } }),
    db.attraction.findMany({ where: published, select: { slug: true, destinationSlug: true, content: true } }),
    db.destination.findMany({ select: { slug: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const choices: RowChoice[] = [];
  const moved = new Set(tours.map((t) => t.slug));
  for (const r of tours) {
    const t = unifiedTourSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (!t.success) continue;
    const kind = t.data.bothTypes ? "Tour & Experience" : t.data.type === "experience" ? "Experience" : "Tour";
    choices.push({ key: `tour:${r.slug}`, title: t.data.title, kind, destinations: t.data.destinations });
  }
  for (const r of experiences) {
    if (moved.has(r.slug)) continue;
    const e = experienceSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (e.success) choices.push({ key: `tour:${r.slug}`, title: e.data.title, kind: "Experience", destinations: e.data.destinations });
  }
  for (const r of attractions) {
    const a = attractionItemSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (a.success) choices.push({ key: `attraction:${r.slug}`, title: a.data.name, kind: "Attraction", destinations: storedAttraction(r).destinations as string[] });
  }
  choices.sort((a, b) => a.title.localeCompare(b.title));
  return { choices, destinations: destinations.map((d) => ({ value: d.slug, label: d.name || d.slug })) };
}
