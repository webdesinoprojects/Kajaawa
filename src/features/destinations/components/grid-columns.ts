"use client";

/**
 * How many columns a card grid has right now, from its breakpoints (4, 3, 2 columns, else 1),
 * so a list can show only complete rows before its "Show more" (Tours page, and the Things to
 * do page since 19 Dec 2026). Server render assumes 4.
 */
import { useCallback, useSyncExternalStore } from "react";

/** Media queries for 4, 3 and 2 columns, widest first; must match the grid's own classes. */
export type GridQueries = readonly [four: string, three: string, two: string];

export function useGridColumns(queries: GridQueries): number {
  const subscribe = useCallback(
    (cb: () => void) => {
      const lists = queries.map((q) => window.matchMedia(q));
      lists.forEach((m) => m.addEventListener("change", cb));
      return () => lists.forEach((m) => m.removeEventListener("change", cb));
    },
    [queries],
  );
  const get = useCallback(() => {
    const index = queries.findIndex((q) => window.matchMedia(q).matches);
    return index < 0 ? 1 : 4 - index;
  }, [queries]);
  return useSyncExternalStore(subscribe, get, () => 4);
}

/**
 * How many cards to show: `limit` (the batches loaded so far), but while more remain, only as
 * many as fill complete rows, so the last row is never half empty (trailing 1–3 wait for "Show more").
 */
export const fullRows = (limit: number, total: number, cols: number) => {
  const target = Math.min(limit, total);
  return target < total ? Math.floor(target / cols) * cols : total;
};
