/**
 * Blog categories ("Travel Guides", "Travel Itineraries"…): one list, edited on Admin →
 * Blog categories (user's decision, 15 Dec 2026). They make the blog's breadcrumbs, e.g.
 * Home > Blog > Categories > Travel Guides, and each gets its own list page.
 *
 * A category's id is its address (/blog/categories/<id>/). Posts will store ids, so
 * renaming a category changes it everywhere; the id never changes after it is saved, so
 * links keep working. Safe for the browser (the editor uses it too).
 */
import { z } from "zod";
import { labelIdFrom } from "@/content/labels/schema";

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The two categories the destination pages read (16 Dec 2026): Travel Guides posts fill
 * their travel guides row, Travel Itineraries posts their itineraries row. They can be
 * renamed (the id stays) but not removed.
 */
export const GUIDES_CATEGORY = "travel-guides";
export const ITINERARIES_CATEGORY = "travel-itineraries";
const BUILT_IN = [GUIDES_CATEGORY, ITINERARIES_CATEGORY] as const;

const category = z.object({
  id: z.string().regex(ID),
  name: z.string().trim().min(1, "Give the category a name.").max(60, "At most 60 characters."),
});
export type BlogCategory = z.infer<typeof category>;

/** A new category typed in the admin has no id yet: it gets one from its name (made unique). */
function withIds(value: unknown) {
  if (!value || typeof value !== "object" || !Array.isArray((value as { categories?: unknown }).categories)) return value;
  const list = (value as { categories: { id?: unknown; name?: unknown }[] }).categories;
  const taken = new Set(list.map((c) => c?.id).filter((id): id is string => typeof id === "string" && ID.test(id)));
  return {
    ...value,
    categories: list.map((c) => {
      if (!c || typeof c !== "object" || (typeof c.id === "string" && c.id)) return c;
      const base = labelIdFrom(String(c.name ?? "")).replace(/-+$/, "") || "category";
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return { ...c, id };
    }),
  };
}

export const blogCategoriesSchema = z.preprocess(
  withIds,
  z
    .object({ categories: z.array(category).max(100, "At most 100 categories.") })
    .superRefine(({ categories }, ctx) => {
      const names = new Map<string, number>();
      categories.forEach((c, i) => {
        const key = c.name.trim().toLowerCase();
        if (names.has(key)) ctx.addIssue({ code: "custom", path: ["categories", i, "name"], message: "Another category already has this name." });
        names.set(key, i);
      });
      const ids = new Set<string>();
      categories.forEach((c, i) => {
        if (ids.has(c.id)) ctx.addIssue({ code: "custom", path: ["categories", i, "id"], message: "Two categories share this address." });
        ids.add(c.id);
      });
      for (const id of BUILT_IN) {
        if (!ids.has(id)) {
          const name = defaultBlogCategories.categories.find((c) => c.id === id)?.name ?? id;
          ctx.addIssue({ code: "custom", path: ["categories"], message: `“${name}” feeds the destination pages and can't be removed. Rename it instead.` });
        }
      }
    }),
);
export type BlogCategoriesSettings = z.infer<typeof blogCategoriesSchema>;

/** The starting list: the client's two examples. */
export const defaultBlogCategories: BlogCategoriesSettings = {
  categories: [
    { id: GUIDES_CATEGORY, name: "Travel Guides" },
    { id: ITINERARIES_CATEGORY, name: "Travel Itineraries" },
  ],
};

export { blogCategoryPath } from "./slugs";
