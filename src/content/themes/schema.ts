/**
 * Themes ("Waterfalls", "Family", "Walks & treks"…): one shared list for tours and
 * experiences, edited on Admin → Themes (decided 14 Dec 2026). A tour or experience ticks
 * its themes once, and on every destination it shows in, the filter chips are the themes
 * its items use. Attractions keep their own themes inside each destination.
 *
 * Items store theme ids, so renaming a theme changes it everywhere. Ids never change
 * after a theme is saved. Safe for the browser (the editors use it too).
 */
import { z } from "zod";
import { labelIdFrom } from "@/content/labels/schema";

const ID = /^[a-z0-9-]+$/;

const theme = z.object({
  id: z.string().regex(ID),
  name: z.string().trim().min(1, "Give the theme a name.").max(40, "At most 40 characters."),
});
export type Theme = z.infer<typeof theme>;

/** A new theme typed in the admin has no id yet: it gets one from its name (made unique). */
function withIds(value: unknown) {
  if (!value || typeof value !== "object" || !Array.isArray((value as { themes?: unknown }).themes)) return value;
  const list = (value as { themes: { id?: unknown; name?: unknown }[] }).themes;
  const taken = new Set(list.map((t) => t?.id).filter((id): id is string => typeof id === "string" && ID.test(id)));
  return {
    ...value,
    themes: list.map((t) => {
      if (!t || typeof t !== "object" || (typeof t.id === "string" && t.id)) return t;
      const base = labelIdFrom(String(t.name ?? "")) || "theme";
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return { ...t, id };
    }),
  };
}

export const themesSchema = z.preprocess(
  withIds,
  z
    .object({ themes: z.array(theme).max(100, "At most 100 themes.") })
    .superRefine(({ themes }, ctx) => {
      const names = new Map<string, number>();
      themes.forEach((t, i) => {
        const key = t.name.trim().toLowerCase();
        if (names.has(key)) ctx.addIssue({ code: "custom", path: ["themes", i, "name"], message: "Another theme already has this name." });
        names.set(key, i);
      });
      const ids = new Set<string>();
      themes.forEach((t, i) => {
        if (ids.has(t.id)) ctx.addIssue({ code: "custom", path: ["themes", i, "id"], message: "Two themes share this id." });
        ids.add(t.id);
      });
    }),
);
export type ThemesSettings = z.infer<typeof themesSchema>;

/**
 * The starting list: Meghalaya's tour themes, then its things to do themes, with the
 * same ids, so the tours and experiences that use them today keep them when they move
 * to this list (phase 2). Near-duplicates are kept for the admin to merge.
 */
export const defaultThemes: ThemesSettings = {
  themes: [
    { id: "waterfalls", name: "Waterfalls" },
    { id: "trekking", name: "Trekking" },
    { id: "honeymoon", name: "Honeymoon" },
    { id: "family", name: "Family" },
    { id: "adventure", name: "Adventure" },
    { id: "camping", name: "Camping" },
    { id: "culture", name: "Culture & food" },
    { id: "walks", name: "Walks & treks" },
    { id: "water", name: "On the water" },
    { id: "views", name: "Sunrise & views" },
    { id: "village", name: "Village life" },
    { id: "food", name: "Food & culture" },
    { id: "night", name: "After dark" },
  ],
};

/** The ticked ids that are still in the list, in the list's order. */
export function knownThemes(ticked: readonly string[], list: readonly Theme[]): Theme[] {
  const on = new Set(ticked);
  return list.filter((t) => on.has(t.id));
}
