/**
 * The order of a destination's Tours and Things to do pages (decided 14 Dec 2026): the
 * items that tick the destination, in the order arranged in its admin; items not arranged
 * yet (new, or just published) come first, newest first. Safe for the browser: the admin
 * shows the same order it will save.
 *
 * `fresh: "last"` puts the ones not arranged yet after the arranged ones instead, oldest
 * first, so the newest is at the end: an attraction's "Tours and experiences that visit …"
 * (client decision, 16 Dec 2026).
 */
export type Arrangeable = { key: string; createdAt: string };

export function arrange<T extends Arrangeable>(items: readonly T[], order: readonly string[], fresh: "first" | "last" = "first"): T[] {
  const place = new Map(order.map((key, i) => [key, i]));
  const byAge = (a: T, b: T) => b.createdAt.localeCompare(a.createdAt) || a.key.localeCompare(b.key);
  const unplaced = items.filter((i) => !place.has(i.key)).sort(fresh === "first" ? byAge : (a, b) => byAge(b, a));
  const placed = items.filter((i) => place.has(i.key)).sort((a, b) => place.get(a.key)! - place.get(b.key)!);
  return fresh === "first" ? [...unplaced, ...placed] : [...placed, ...unplaced];
}
