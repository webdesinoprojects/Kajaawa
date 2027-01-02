/** "Good to add" on an attraction's form (good-to-add.ts). Its Google title and description are automatic while empty. */
import type { Attraction } from "@/content/attractions/schema";
import { googleItems, noLines, noText, photoCountItem, type MissingItem } from "@/features/admin-shell/good-to-add";

export function attractionGoodToAdd(a: Attraction): MissingItem[] {
  const items: MissingItem[] = [];
  const add = (path: string, label: string, why: string) => items.push({ path, label, why });
  if (noText(a.place)) add("place", "Place", "Shows visitors where it is, under the name.");
  items.push(...photoCountItem("images", [a.image, ...a.images].filter((p) => p?.src).length));
  // Ticked but empty is "needed before publishing".
  if (!a.details) add("details", "About text", "Without page details, the page shows only the short text.");
  if (noText(a.details?.timings)) add(a.details ? "details.timings" : "details", "Timings", "Visitors often search Google for the opening times.");
  if (noText(a.details?.entry)) add(a.details ? "details.entry" : "details", "Entry fee", "Another thing visitors often search for. “Free” is an answer too.");
  if (noText(a.details?.bestTime)) add(a.details ? "details.bestTime" : "details", "Best time", "Helps visitors plan when to go.");
  if (a.details && noLines(a.details.tips)) add("details.tips", "Tips", "Useful advice makes the page worth visiting.");
  if (!a.themes.length) add("themes", "Theme", "Visitors filter attractions by theme.");
  return [...items, ...googleItems(a.seo, { automatic: { description: true } })];
}
