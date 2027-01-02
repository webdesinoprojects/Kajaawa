/** "Good to add" on a tour's form (good-to-add.ts). */
import type { UnifiedTour } from "@/content/tours/unified-schema";
import { googleItems, noFaqs, noLines, noText, photoCountItem, type MissingItem } from "@/features/admin-shell/good-to-add";

/** `shownReviews`: how many of its reviews visitors see; null = this person may not see reviews. */
export function tourGoodToAdd(tour: UnifiedTour, shownReviews: number | null): MissingItem[] {
  const items: MissingItem[] = [];
  const add = (path: string, label: string, why: string) => items.push({ path, label, why });

  items.push(...photoCountItem("gallery", tour.gallery.filter((p) => p.src).length));
  if (noText(tour.duration.label)) add("duration.label", "Duration text", "Cards show how long the trip is.");
  if (noLines(tour.categories)) add("categories", "Category tags", "The tags above the title tell visitors what kind of trip it is.");
  if (noText(tour.summary)) add("summary", "Intro summary", "The first lines visitors read, also on cards.");
  if (noLines(tour.highlights)) add("highlights", "Highlights", "Visitors see the best parts at a glance.");

  const priced = tour.packages.some((p) => p.priceOptions.some((o) => o.price > 0));
  if (!priced) {
    if (shownReviews === 0) add("packages", "Price or review", "Without either, Google can't show a price or stars.");
    else add("packages", "Price", "Without one, the page asks visitors to enquire about the price.");
  }

  if (noLines(tour.includes)) add("includes", "What's included", "Visitors want to know what they pay for.");
  if (noFaqs(tour.faqs)) add("faqs", "FAQs", "Answers visitors' questions, and Google reads them too.");
  if (!tour.destinations.length) add("destinations", "Destination", "Without one, no destination page lists it.");

  return [...items, ...googleItems(tour.seo)];
}
