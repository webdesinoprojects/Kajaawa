/** "Good to add" on a destination's form (good-to-add.ts). Its other pages use the main page's parts while theirs are empty, so only the main page is listed. */
import type { DestinationData } from "@/content/destinations/schema";
import { googleItems, noFaqs, noText, type MissingItem } from "@/features/admin-shell/good-to-add";

export function destinationGoodToAdd(d: DestinationData): MissingItem[] {
  const items: MissingItem[] = [];
  const add = (path: string, label: string, why: string) => items.push({ path, label, why });
  if (!d.quickFacts.length) add("quickFacts", "Quick facts", "Best time, nearest airport and so on, beside the title.");
  if (noText(d.statement)) add("statement", "Must-visit line", "The big line that says why to come here.");
  if (!d.facts.length) add("facts", "Good to know", "Short tips visitors look for before a trip.");
  if (!d.info) add("info", "Travel information", "Best time, how to reach and weather: what people search Google for.");
  if (noFaqs(d.faqs)) add("faqs", "FAQs", "Answers visitors' questions, and Google reads them too.");
  if (!d.nearby.length) add("nearby", "Related destinations", "Leads visitors and Google to your other destinations.");
  if (!d.why.length) add("why", "Why choose us", "Reasons to book with you.");
  return [...items, ...googleItems(d.seo, { needed: { description: true } })];
}
