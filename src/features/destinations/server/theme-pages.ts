import "server-only";
import { inDestination } from "@/features/attractions/server/in-destination";
import { experienceSchema } from "@/content/experiences/schema";
import { unifiedTourSchema } from "@/content/tours/unified-schema";
import { getThemeLists } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
import { experienceThemeTitle } from "../experience-theme";
import { phraseOf } from "../tour-length";
import { placesThemeTitle } from "../places-theme";

/** A theme page a destination has, for its editor's Theme pages tab (19 Dec 2026). */
export type ThemePageChoice = {
  /** The theme's id; its page is /destinations/<slug>/<id>-tours/. */
  id: string;
  /** Its name in Admin → Themes ("Family"). */
  name: string;
  /** The page's automatic title ("Meghalaya family tour packages"), shown greyed in its Title box. */
  title: string;
  /** How many published tours on the Tours page carry it. */
  tours: number;
};

/**
 * The themes that have a page in this destination: those carried by at least one published
 * tour that ticks the destination and shows on its Tours page, as on the website. In Admin →
 * Themes order. Drafts don't count: their pages don't exist yet.
 */
export async function themePageChoices(slug: string, name: string): Promise<ThemePageChoice[]> {
  const [rows, themes] = await Promise.all([
    getDb().tour.findMany({ where: { status: "published", content: { path: ["destinations"], array_contains: [slug] } }, select: { slug: true, content: true } }),
    getThemeLists(),
  ]);
  const counts = new Map<string, number>();
  for (const r of rows) {
    const parsed = unifiedTourSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (!parsed.success || !parsed.data.pages.includes("tours")) continue;
    for (const id of new Set(parsed.data.themes)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return themes.tours.flatMap((t) => {
    const tours = counts.get(t.id) ?? 0;
    return tours ? [{ id: t.id, name: t.name, title: `${name} ${phraseOf({ label: t.name, wording: t.wording })} tour packages`, tours }] : [];
  });
}


/** An experience theme page a destination has, for the Theme pages tab (19 Dec 2026). */
export type ExperienceThemePageChoice = {
  /** The experience theme's id; its page is /destinations/<slug>/<id>-things-to-do/. */
  id: string;
  name: string;
  /** The automatic title ("Adventure experiences in Meghalaya"), shown greyed in its Title box. */
  title: string;
  /** How many published things to do on the Things to do page carry it. */
  things: number;
};

/**
 * The experience themes that have a page in this destination: those carried (as Things to do
 * themes) by at least one published tour or experience that ticks the destination and shows on
 * its Things to do page. In Admin → Themes order; drafts don't count.
 */
export async function experienceThemePageChoices(slug: string, name: string): Promise<ExperienceThemePageChoice[]> {
  const where = { status: "published" as const, content: { path: ["destinations"], array_contains: [slug] } };
  const [tours, experiences, themes] = await Promise.all([
    getDb().tour.findMany({ where, select: { slug: true, content: true } }),
    // Experiences not moved into the tour list yet (18 Dec 2026).
    getDb().experience.findMany({ where, select: { slug: true, content: true } }),
    getThemeLists(),
  ]);
  const counts = new Map<string, number>();
  const count = (ids: string[]) => {
    for (const id of new Set(ids)) counts.set(id, (counts.get(id) ?? 0) + 1);
  };
  for (const r of tours) {
    const parsed = unifiedTourSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (parsed.success && parsed.data.pages.includes("things")) count(parsed.data.thingsThemes);
  }
  for (const r of experiences) {
    const parsed = experienceSchema.safeParse({ ...(r.content as object), slug: r.slug });
    if (parsed.success && parsed.data.pages.includes("things")) count(parsed.data.themes);
  }
  return themes.experiences.flatMap((t) => {
    const things = counts.get(t.id) ?? 0;
    return things ? [{ id: t.id, name: t.name, title: experienceThemeTitle(t.name, name), things }] : [];
  });
}


/** A places theme page a destination can have, for the Theme pages tab (21 Dec 2026). */
export type AttractionThemePageChoice = {
  /** The attraction theme's id ("waterfalls"); its page is /destinations/<slug>/waterfalls-places/. */
  id: string;
  name: string;
  /** The automatic title ("Waterfalls in Meghalaya"), shown greyed in its Title box. */
  title: string;
  /** How many of the destination's published attractions have it. */
  places: number;
};

/**
 * The attraction themes that can have a page in this destination: those at least one of its
 * published attractions has. In Admin → Themes order; drafts don't count.
 */
export async function attractionThemePageChoices(slug: string, name: string): Promise<AttractionThemePageChoice[]> {
  const [rows, themes] = await Promise.all([
    getDb().attraction.findMany({ where: { ...inDestination(slug), status: "published" }, select: { content: true } }),
    getThemeLists(),
  ]);
  const counts = new Map<string, number>();
  for (const r of rows) {
    const ids = (r.content as { themes?: unknown } | null)?.themes;
    if (!Array.isArray(ids)) continue;
    for (const id of new Set(ids.filter((x): x is string => typeof x === "string"))) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return themes.attractions.flatMap((t) => {
    const places = counts.get(t.id) ?? 0;
    return places ? [{ id: t.id, name: t.name, title: placesThemeTitle(t.name, name), places }] : [];
  });
}
