/**
 * Reading what a destination needs from a picked tour or experience: its length in
 * days, its route as place names, and whether it belongs to the destination (for the
 * admin's "Suggested" lists). Safe for the browser.
 */

/**
 * Whole days from a duration text: "6 Days / 5 Nights" → 6, "1-Day" → 1, "1-2 hr" or
 * "30 min" → 1 (a few hours count as a day out). null when it can't be read (empty
 * or unusual text): the tour then has no length filter and isn't a thing to do.
 */
export function daysFromDuration(text: string | null | undefined): number | null {
  if (!text) return null;
  const days = /(\d+)\s*-?\s*days?\b/i.exec(text);
  if (days) return Math.max(1, Number(days[1]));
  if (/\b(hrs?|hours?|mins?|minutes?)\b/i.test(text) || /\d\s*(hr|min)/i.test(text)) return 1;
  return null;
}

/** True for a tour short enough for the Things to do page: a day or less. */
export const isShort = (days: number | null) => days !== null && days <= 1;

/** "Shillong (1N) Cherrapunji (1N)" → ["Shillong", "Cherrapunji"]; also splits on commas and arrows. */
export function placesFromRoute(route: string | null | undefined): string[] {
  if (!route) return [];
  return route
    .replace(/\([^)]*\)/g, "|")
    .split(/[|,→>]+|\s+-\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/**
 * Whether a tour or experience belongs to a destination, by its name and address:
 * true when either mentions the destination's name or one of its places, as whole
 * words ("Camping in Nongriat" matches "Nongriat"; "Shillong Airport (Umroi)" matches
 * on all its words).
 */
export function mentionsPlace(texts: readonly string[], places: readonly string[]): boolean {
  const hay = words(texts.join(" "));
  return places.some((p) => {
    const needle = words(p);
    return needle.trim() !== "" && hay.includes(needle);
  });
}
