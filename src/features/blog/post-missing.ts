/** "Good to add" on a blog post's form (good-to-add.ts). Its Google title and description are the post's title and summary while empty. */
import type { BlogNode, BlogPost } from "@/content/blog/schema";
import { googleItems, type MissingItem } from "@/features/admin-shell/good-to-add";

/** Below this, Google often sees an article as too thin to show. */
const MIN_WORDS = 300;

function textOf(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: unknown; content?: unknown };
  return `${typeof n.text === "string" ? n.text : ""}${Array.isArray(n.content) ? ` ${n.content.map(textOf).join("")} ` : ""}`;
}
const hasHeading = (nodes: readonly BlogNode[]) => nodes.some((n) => n.type === "heading");

export function postGoodToAdd(post: BlogPost): MissingItem[] {
  const items: MissingItem[] = [];
  const add = (path: string, label: string, why: string) => items.push({ path, label, why });
  if (!post.cover) add("cover", "Cover photo", "Behind the title, on its card and in link previews.");
  const words = post.body.content.map(textOf).join(" ").split(/\s+/).filter(Boolean).length;
  if (!words) add("body", "Article text", "The post has no text yet.");
  else if (words < MIN_WORDS) add("body", "Longer article", `It has ${words} ${words === 1 ? "word" : "words"}. Google prefers articles of ${MIN_WORDS} or more.`);
  if (words >= MIN_WORDS && !hasHeading(post.body.content)) add("body", "Headings in the article", "They make a long article easier to read, for visitors and Google.");
  if (!post.category) add("category", "Category", "Without one, the post shows only on the main blog page.");
  if (!post.destinations.length) add("destinations", "Destination", "Without one, no destination page shows it.");
  return [...items, ...googleItems(post.seo, { automatic: { description: true } })];
}
