import "server-only";
import { getThemeLists } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";

/**
 * "Where this shows" on a tour or an experience (decided 14 Dec 2026): the destinations it
 * ticks and its themes (Admin → Themes: tour and experience lists). Used by both editors and their saves.
 */

/** Every destination (drafts too, marked), A–Z: what the editors offer to tick. */
export async function destinationChoices(): Promise<{ value: string; label: string }[]> {
  const rows = await getDb().destination.findMany({ select: { slug: true, name: true, status: true }, orderBy: [{ name: "asc" }, { slug: "asc" }] });
  return rows.map((r) => ({ value: r.slug, label: `${r.name || r.slug}${r.status === "draft" ? " (draft)" : ""}` }));
}

/**
 * Cleans these ticks on every save. A destination that no longer exists and a theme no
 * longer in its list on Admin → Themes are both dropped without a word: deleting one takes
 * it off every tour and experience (user's decisions, 14 Dec 2026). Unpublished
 * destinations keep their ticks, so their tours are back when they are published again.
 * Duplicates go too. Each theme field is checked against its own list (15 Dec 2026): a
 * tour's `themes` and an experience's `toursThemes` against the tour list, an experience's
 * `themes` and a tour's `thingsThemes` against the experience list.
 */
export async function checkWhereItShows<T extends { destinations: string[]; themes: string[]; thingsThemes?: string[]; toursThemes?: string[] }>(
  item: T,
  kind: "tour" | "experience",
): Promise<T> {
  const ticked = [...new Set(item.destinations)];
  const existing = ticked.length
    ? new Set((await getDb().destination.findMany({ where: { slug: { in: ticked } }, select: { slug: true } })).map((d) => d.slug))
    : new Set<string>();
  const lists = await getThemeLists();
  const keep = (ids: readonly string[], list: readonly { id: string }[]) => {
    const known = new Set(list.map((t) => t.id));
    return [...new Set(ids)].filter((id) => known.has(id));
  };
  const own = kind === "tour" ? lists.tours : lists.experiences;
  return {
    ...item,
    destinations: ticked.filter((slug) => existing.has(slug)),
    themes: keep(item.themes, own),
    ...(item.thingsThemes && { thingsThemes: keep(item.thingsThemes, lists.experiences) }),
    ...(item.toursThemes && { toursThemes: keep(item.toursThemes, lists.tours) }),
  };
}

/** The destinations among `slugs` that exist (drafts too), once each, in the order given. */
export async function existingDestinations(slugs: readonly string[]): Promise<string[]> {
  const ticked = [...new Set(slugs)];
  if (!ticked.length) return [];
  const found = new Set((await getDb().destination.findMany({ where: { slug: { in: ticked } }, select: { slug: true } })).map((d) => d.slug));
  return ticked.filter((slug) => found.has(slug));
}

/**
 * A cab page's "Where this cab shows" (client decisions, 17 Dec 2026), cleaned on every save like a
 * tour's: a destination that no longer exists and a trip type no longer in the Trip types list (Admin →
 * Themes) are dropped without a word, repeats too.
 */
export async function checkCabShows<T extends { destinations: string[]; cabTypes: string[] }>(item: T): Promise<T> {
  const [destinations, lists] = await Promise.all([existingDestinations(item.destinations), getThemeLists()]);
  const known = new Set(lists.cabs.map((t) => t.id));
  return { ...item, destinations, cabTypes: [...new Set(item.cabTypes)].filter((id) => known.has(id)) };
}
