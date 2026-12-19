import type { HomeRowPick } from "@/content/settings/schema";
import { arrange } from "@/features/destinations/arrange";

/** A page that ticks home rows (how rows were filled before 19 Dec 2026), with its own card title and photo. */
export type RowTickSource = { path: string; rows: readonly string[]; createdAt: string; ownTitle?: string | null; ownImage?: string | null };

/**
 * A home row's cards for a row not switched to picked cards yet: the pages that tick it, in
 * the order arranged for it, with their own card title and photo (client decision, 19 Dec
 * 2026: copy the cards in as they show today). Safe for the browser.
 */
export function picksFromTicks(row: { id: string; order: readonly string[] }, ticks: readonly RowTickSource[]): HomeRowPick[] {
  const ticked = ticks.filter((t) => t.rows.includes(row.id)).map((t) => ({ ...t, key: t.path }));
  return arrange(ticked, row.order).map((t) => ({
    href: t.path,
    ...(t.ownTitle ? { title: t.ownTitle } : {}),
    ...(t.ownImage ? { image: { src: t.ownImage, alt: "" } } : {}),
  }));
}
