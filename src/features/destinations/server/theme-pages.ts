import "server-only";
import { unifiedTourSchema } from "@/content/tours/unified-schema";
import { getThemeLists } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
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
