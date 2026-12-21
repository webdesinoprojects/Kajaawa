/**
 * A taxi page's labels (client request, 20 Dec 2026): short selling points such as "No Hidden
 * Charges", each with an icon, in a strip above the page's first heading. Edited in Admin →
 * Pages → Top of the page → Labels and saved in the page's `badges`.
 *
 * Pages saved before that have them as the first short lines of their content: `splitBadges`
 * takes them from there (the page shows them, the editor starts from them; saving moves them).
 * Pure, safe for the browser.
 */
import type { PageBlock } from "./schema";

export const BADGE_ICONS = ["car", "rupee", "steering", "headset", "shield", "check"] as const;
export type BadgeIcon = (typeof BADGE_ICONS)[number];
export type Badge = { text: string; icon: BadgeIcon };

export const BADGE_ICON_LABELS: Record<BadgeIcon, string> = {
  car: "Car",
  rupee: "Rupee",
  steering: "Steering wheel",
  headset: "Headset",
  shield: "Shield",
  check: "Tick",
};

/** At most this many labels. */
export const MAX_BADGES = 6;

/** An icon for a label, by its words (for labels taken from the old lines). */
export function iconFor(text: string): BadgeIcon {
  const t = text.toLowerCase();
  if (/driver/.test(t)) return "steering";
  if (/hidden|charge|price|fare|cost/.test(t)) return "rupee";
  if (/assist|support|help|24/.test(t)) return "headset";
  if (/car|cab|vehicle|clean|maintain/.test(t)) return "car";
  if (/safe|verified|trust/.test(t)) return "shield";
  return "check";
}

const lineText = (b: Extract<PageBlock, { type: "p" }>) => b.content.map((r) => r.text).join("").replace(/\s+/g, " ").trim();

/**
 * The labels a page saved before 20 Dec 2026 opens with: its first lines while they are short
 * (5 words, 40 characters at most) and not links; and its content without them.
 */
export function splitBadges(blocks: readonly PageBlock[]): { badges: Badge[]; blocks: PageBlock[] } {
  const badges: Badge[] = [];
  let i = 0;
  for (; i < blocks.length && badges.length < MAX_BADGES; i++) {
    const b = blocks[i]!;
    if (b.type !== "p" || b.content.some((r) => r.href)) break;
    const text = lineText(b);
    if (!text || text.length > 40 || text.split(" ").length > 5) break;
    badges.push({ text, icon: iconFor(text) });
  }
  return { badges, blocks: blocks.slice(i) };
}
