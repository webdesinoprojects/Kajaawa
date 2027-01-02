import "server-only";
import { ADMIN_PATHS } from "@/config/admin";
import { storedAttraction } from "@/content/attractions/schema";
import type { ArrangeItem } from "@/features/destinations/components/editor/arrange-list";
import { getDb } from "@/server/db/prisma";
import type { AttractionChoice } from "../components/attraction-picker";

/**
 * The attractions that tour and experience itinerary days pick (client decisions, 16 Dec 2026):
 * what their editors offer, and the clean-up on every save.
 */

/**
 * Every attraction (drafts too, marked) with its destinations' names, A–Z, for the itinerary
 * days' search box: any destination's attraction can be picked. No permission check: the
 * editor's page has already checked tours:view.
 */
export async function attractionChoices(): Promise<AttractionChoice[]> {
  const db = getDb();
  const [rows, destinations] = await Promise.all([
    db.attraction.findMany({ select: { slug: true, name: true, destinationSlug: true, content: true, status: true }, orderBy: [{ name: "asc" }, { slug: "asc" }] }),
    db.destination.findMany({ select: { slug: true, name: true } }),
  ]);
  const names = new Map(destinations.map((d) => [d.slug, d.name || d.slug]));
  const named = (r: (typeof rows)[number]) => (storedAttraction(r).destinations as string[]).map((d) => names.get(d) ?? d).join(", ");
  return rows.map((r) => ({ slug: r.slug, name: r.name || r.slug, destination: named(r), draft: r.status !== "published" }));
}

/**
 * Drops, on save, picks of attractions that no longer exist (deleted ones come off quietly, as
 * on the website) and repeats within a day. `days` lists every itinerary day of the item; each
 * is returned with its cleaned `attractions` by `rebuild`.
 */
export async function keepKnownAttractions<T, D extends { attractions: string[] }>(item: T, days: (item: T) => D[], rebuild: (item: T, clean: (day: D) => D) => T): Promise<T> {
  const picked = [...new Set(days(item).flatMap((d) => d.attractions))];
  if (!picked.length) return item;
  const known = new Set((await getDb().attraction.findMany({ where: { slug: { in: picked } }, select: { slug: true } })).map((a) => a.slug));
  return rebuild(item, (day) => ({ ...day, attractions: [...new Set(day.attractions)].filter((s) => known.has(s)) }));
}

/**
 * The tours and experiences whose itinerary days pick an attraction (drafts too, marked), for
 * the order list in its editor: arranged there, added or removed only in their own itineraries.
 */
export async function attractionVisitors(slug: string): Promise<ArrangeItem[]> {
  const db = getDb();
  const where = { content: { path: ["attractions"], array_contains: [slug] } };
  const [tours, experiences] = await Promise.all([
    db.tour.findMany({ where, select: { id: true, slug: true, title: true, status: true, createdAt: true, content: true } }),
    db.experience.findMany({ where, select: { id: true, slug: true, title: true, status: true, createdAt: true } }),
  ]);
  const note = (kind: string, status: string) => (status === "published" ? kind : `${kind}, draft, not shown`);
  // One tour list since 18 Dec 2026: a tour's type keeps a former experience's "experience:<slug>"
  // key (arranged orders stay), and an experience already moved isn't listed twice.
  const moved = new Set(tours.map((t) => t.slug));
  const typeOf = (t: { content: unknown }) => ((t.content as { type?: unknown } | null)?.type === "experience" ? "experience" : "tour");
  return [
    ...tours.map((t) => ({ key: `${typeOf(t)}:${t.slug}`, title: t.title || t.slug, note: note(typeOf(t), t.status), href: `${ADMIN_PATHS.tours}${t.id}/`, createdAt: t.createdAt.toISOString() })),
    ...experiences.filter((e) => !moved.has(e.slug)).map((e) => ({ key: `experience:${e.slug}`, title: e.title || e.slug, note: note("experience", e.status), href: `${ADMIN_PATHS.experiences}${e.id}/`, createdAt: e.createdAt.toISOString() })),
  ];
}
