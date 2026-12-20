import "server-only";
import { experienceSchema } from "@/content/experiences/schema";
import { unifiedTourSchema } from "@/content/tours/unified-schema";
import { getThemeLists } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
import { experienceThemeTitle } from "../experience-theme";
import { phraseOf } from "../tour-length";

/** A theme page a destination has, for its editor's Theme pages tab (19 Dec 2026). */
export type ThemePageChoice = {
  /** The theme's id, also the page's address: /destinations/<slug>/tours/<id>/. */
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
  /** The experience theme's id, also the page's address: /destinations/<slug>/experiences/<id>/. */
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
