/** "Good to add" on a cab page's form (good-to-add.ts). */
import type { CabPage } from "@/content/cabs/schema";
import { googleItems, noFaqs, type MissingItem } from "@/features/admin-shell/good-to-add";

/** `hasPrice`: Cab fares has a price for its cards. `hasLocations`: there are cab locations to tick. */
export function cabPageGoodToAdd(page: CabPage, { hasPrice, hasLocations }: { hasPrice: boolean; hasLocations: boolean }): MissingItem[] {
  const items: MissingItem[] = [];
  const add = (path: string, label: string, why: string) => items.push({ path, label, why });
  if (!page.heroImage) add("heroImage", "Hero photo", "Without one, its cards show a plain placeholder photo.");
  if (!page.cabTypes.length) add("cabTypes", "Trip type", "Visitors filter cabs by it, and it opens the right search form.");
  if (!page.blocks.some((b) => b.type !== "added")) add("blocks", "Article", "Without text, Google has little to show this page for.");
  else if (!page.blocks.some((b) => b.type === "faq" && !noFaqs(b.items))) add("blocks", "FAQs in the article", "Answers visitors' questions, and Google reads them too.");
  if (!hasPrice && !page.cardFare) add("cardFare", "Starting price on cards", "Cab fares has no price for this page, so its cards show none.");
  if (!page.destinations.length) add("destinations", "Destination", "Without one, no destination page lists this cab.");
  if (hasLocations && !page.locations.length) add("locations", "Cab location", "Without one, the main cabs page doesn't list it under a location.");
  return [...items, ...googleItems(page.seo)];
}
