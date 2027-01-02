/** "Good to add" on an old-site page's form, and on the company and legal pages' (good-to-add.ts). */
import { FIXED_PAGE_CATEGORIES, GUIDE_CATEGORIES } from "@/content/pages/categories";
import type { Page } from "@/content/pages/schema";
import { googleItems, noFaqs, type MissingItem } from "@/features/admin-shell/good-to-add";

export function pageGoodToAdd(page: Page): MissingItem[] {
  const items: MissingItem[] = [];
  const add = (path: string, label: string, why: string) => items.push({ path, label, why });
  if (page.category === "legal" && !page.lastUpdated) add("lastUpdated", "Last updated date", "Shows visitors the policy is current.");
  if (!FIXED_PAGE_CATEGORIES.includes(page.category)) {
    // A guide's photo is "needed before publishing".
    if (!page.hero && !GUIDE_CATEGORIES.includes(page.category)) add("hero", "Hero photo", "Behind the title and in link previews. Without one, a plain dark panel shows.");
    const own = page.blocks.filter((b) => b.type !== "added");
    if (!own.length) add("blocks", "Content", "Without text, Google has little to show this page for.");
    else {
      if (page.category === "package_list" && !own.some((b) => b.type === "tours" && b.slugs.length)) add("blocks", "Tour cards", "This is a package list, but it has no tours on it.");
      if (!own.some((b) => b.type === "faq" && !noFaqs(b.items))) add("blocks", "FAQs in the content", "Answers visitors' questions, and Google reads them too.");
    }
  }
  return [...items, ...googleItems(page.seo, { needed: { description: true } })];
}
