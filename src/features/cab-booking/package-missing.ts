/** "Good to add" on a taxi package's form (good-to-add.ts). Its Google title is automatic while empty. */
import { googleItems, noLines, photoCountItem, type MissingItem } from "@/features/admin-shell/good-to-add";
import type { TaxiPackageInput } from "./cab-fares-admin.schema";

export function packageGoodToAdd(p: TaxiPackageInput): MissingItem[] {
  const items: MissingItem[] = [];
  const add = (path: string, label: string, why: string) => items.push({ path, label, why });
  const photos = p.gallery.filter(Boolean).length;
  // Without photos of its own, the page shows the cover photo alone.
  items.push(...photoCountItem("gallery", photos || (p.cover ? 1 : 0)));
  if (!p.prices.some((row) => row.price > 0)) add("prices", "Price", "Without one, the website shows “Price on request”.");
  if (noLines(p.about)) add("about", "About text", "Tells visitors, and Google, what the trip is.");
  if (noLines(p.places)) add("places", "Places covered", "Shown on the page and on its cards.");
  if (!p.itinerary.length) add("itinerary", "Itinerary", "Visitors want to see what happens each day.");
  else if (p.days > p.itinerary.length) add("itinerary", "More itinerary days", `The package is ${p.days} days, and ${p.itinerary.length} ${p.itinerary.length === 1 ? "is" : "are"} written.`);
  if (noLines(p.inclusions)) add("inclusions", "Included", "Visitors want to know what they pay for.");
  if (noLines(p.exclusions)) add("exclusions", "Not included", "Avoids surprises and questions later.");
  if (!p.destinations.length) add("destinations", "Destination", "Without one, no destination's Cabs page lists it.");
  return [...items, ...googleItems({ title: p.seo.title, description: p.excerpt }, { descriptionPath: "excerpt" })];
}
