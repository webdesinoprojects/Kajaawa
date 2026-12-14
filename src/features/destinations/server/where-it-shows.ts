import "server-only";
import { getThemes } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";

/**
 * "Where this shows" on a tour or an experience (decided 14 Dec 2026): the destinations it
 * ticks and its themes (Admin → Themes). Used by both editors and their saves.
 */

/** Every destination (drafts too, marked), A–Z: what the editors offer to tick. */
export async function destinationChoices(): Promise<{ value: string; label: string }[]> {
  const rows = await getDb().destination.findMany({ select: { slug: true, name: true, status: true }, orderBy: [{ name: "asc" }, { slug: "asc" }] });
  return rows.map((r) => ({ value: r.slug, label: `${r.name || r.slug}${r.status === "draft" ? " (draft)" : ""}` }));
}

/**
 * Cleans these ticks on every save. A destination that no longer exists and a theme no
 * longer on Admin → Themes are both dropped without a word: deleting one takes it off every
 * tour and experience (user's decisions, 14 Dec 2026). Unpublished destinations keep their
 * ticks, so their tours are back when they are published again. Duplicates go too.
 */
export async function checkWhereItShows<T extends { destinations: string[]; themes: string[] }>(item: T): Promise<T> {
  const ticked = [...new Set(item.destinations)];
  const existing = ticked.length
    ? new Set((await getDb().destination.findMany({ where: { slug: { in: ticked } }, select: { slug: true } })).map((d) => d.slug))
    : new Set<string>();
  const known = new Set((await getThemes()).map((t) => t.id));
  return {
    ...item,
    destinations: ticked.filter((slug) => existing.has(slug)),
    themes: [...new Set(item.themes)].filter((id) => known.has(id)),
  };
}
