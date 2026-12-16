/**
 * The home page's photo-card rows, filled by pages ticking them (decided 15 Dec 2026).
 * Shared by the import script (src/content/settings/defaults.ts gives today's rows) and the
 * one-off switch-over of a database saved before then (scripts/switch-home-rows.ts): both
 * turn "these cards are in this row" into each page's `home` ticks. Safe for the browser.
 */
import type { PageCategory } from "@/content/pages/categories";

/** The three rows that used to list every published guide of their kind. */
export const GUIDE_ROWS: readonly { id: string; category: PageCategory }[] = [
  { id: "tourism", category: "tourism" },
  { id: "places-to-visit", category: "places_to_visit" },
  { id: "things-to-do", category: "things_to_do" },
];

/** A row whose cards were typed by hand: each card's title, page and photo. */
export type TypedCardRow = { id: string; cards: { title: string; href: string; image: string | null }[] };

/** What a page stores (`home` in its content). */
export type PageHome = { rows: string[]; title?: string; image?: string };

/**
 * A page's ticks: the guide row of its kind, and every typed row with a card for it. Its
 * card keeps the typed title and photo where they differ from the page's own, so the home
 * page looks the same after the switch; the first card wins if two rows typed it
 * differently (`conflict`). Undefined: on no row.
 */
export function homeTicksFor(
  page: { path: string; category: string; title: string; heroSrc: string | null },
  typedRows: readonly TypedCardRow[],
): { home: PageHome; conflict: boolean } | undefined {
  const guide = GUIDE_ROWS.find((g) => g.category === page.category);
  const cards = typedRows.flatMap((row) => row.cards.filter((c) => c.href === page.path).map((card) => ({ row: row.id, card })));
  const rows = [...(guide ? [guide.id] : []), ...cards.map((c) => c.row)];
  if (!rows.length) return undefined;
  const first = cards[0]?.card;
  const home: PageHome = {
    rows: [...new Set(rows)],
    ...(first && first.title !== page.title && { title: first.title }),
    ...(first?.image && first.image !== page.heroSrc && { image: first.image }),
  };
  const conflict = cards.some((c) => c.card.title !== first!.title || c.card.image !== first!.image);
  return { home, conflict };
}
