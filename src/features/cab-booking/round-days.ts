/**
 * Round trips priced per day by trip length (client request, 25 Dec 2026). A route lists the day
 * each group starts from ([1, 2, 4, 10] = same day, 2–3 days, 4–9 days, 10 days or more), and each cab has one
 * price per day for each group, in the same order. The whole trip is charged at its group's price:
 * days × price. The last group has no end. No groups = the older way (same-day price + extra days).
 * Safe for the browser.
 */

export const MAX_DAY_GROUPS = 9;
export const MAX_GROUP_START = 365;

/**
 * The groups with coming back the same day as its own (client request, 26 Dec 2026). A route saved
 * before with "1–3 days" together gets the same price for both, so nothing changes until staff do.
 */
export function withSameDay<T>(starts: readonly number[], perDay: readonly T[]): { starts: number[]; perDay: T[] } {
  if (!starts.length || starts[1] === 2) return { starts: [...starts], perDay: [...perDay] };
  return { starts: [1, 2, ...starts.slice(1)], perDay: perDay.length ? [perDay[0]!, perDay[0]!, ...perDay.slice(1)] : [] };
}

/** Which group a trip of `days` days is in. */
export function groupOf(starts: readonly number[], days: number): number {
  let at = 0;
  starts.forEach((from, i) => {
    if (days >= from) at = i;
  });
  return at;
}

/** "Same day", "2–3 days", "4 days", "10 days or more". */
export function groupLabel(starts: readonly number[], i: number): string {
  const from = starts[i]!;
  const next = starts[i + 1];
  if (next === undefined) return from === 1 ? "Any number of days" : `${from} days or more`;
  if (from === 1 && next === 2) return "Same day";
  const to = next - 1;
  return to <= from ? `${from} day${from === 1 ? "" : "s"}` : `${from}–${to} days`;
}

/** Where a longer trip would cost less in total than one a day shorter: each group start with that dip. */
export function priceDips(starts: readonly number[], perDay: readonly (number | null | undefined)[]): { days: number; total: number; shorter: number }[] {
  return starts.flatMap((from, i) => {
    const now = perDay[i];
    const before = perDay[i - 1];
    if (!i || !now || !before || !(from > 1)) return [];
    const shorter = (from - 1) * before;
    const total = from * now;
    return total < shorter ? [{ days: from, total, shorter }] : [];
  });
}
