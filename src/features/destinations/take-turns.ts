/**
 * Mixes groups by taking turns: the first of each group, then the second of each, and so on. The
 * /attractions/ and /things-to-do/ pages use it so their first rows aren't all from one destination (1 Jan 2027).
 */
export function takeTurns<T>(groups: readonly (readonly T[])[]): T[] {
  const longest = Math.max(0, ...groups.map((g) => g.length));
  return Array.from({ length: longest }, (_, i) => groups.flatMap((g) => (i < g.length ? [g[i]!] : []))).flat();
}

/** The list without repeats, each where it first comes. */
export function eachOnce<T>(items: readonly T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(keyOf(i)) && seen.add(keyOf(i)));
}
