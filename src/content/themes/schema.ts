/**
 * Themes ("Waterfalls", "Family", "Walks & treks"…). Since 15 Dec 2026 tours, experiences
 * and attractions each have their own list (`themeListsSchema`, below), edited on Admin →
 * Themes. The single shared list for tours and experiences (`themesSchema`, decided 14 Dec
 * 2026) is still stored for the live site's older code until this work is deployed
 * (TODO.md), and nothing here reads it.
 *
 * Items store theme ids, so renaming a theme changes it everywhere. Ids never change
 * after a theme is saved. Safe for the browser (the editors use it too).
 */
import { z } from "zod";
import { CAB_TYPES } from "@/content/cabs/types";
import { labelIdFrom } from "@/content/labels/schema";

const ID = /^[a-z0-9-]+$/;

const theme = z.object({
  id: z.string().regex(ID),
  name: z.string().trim().min(1, "Give the theme a name.").max(40, "At most 40 characters."),
  /**
   * How the theme reads inside a sentence on its destination theme pages ("river and lake"
   * in "Meghalaya river and lake tour packages"), when the name doesn't ("On the water").
   * Empty: the name, lowercased (15 Dec 2026).
   */
  wording: z.string().trim().max(40, "At most 40 characters.").optional(),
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

/* ------------------------------------------------------------------------------------ */
/* Three theme lists (decided 15 Dec 2026)                                               */
/* ------------------------------------------------------------------------------------ */

/**
 * Tours, experiences and attractions each have their own theme list, shared by every
 * destination (user's decision, 15 Dec 2026): tour themes say who a tour is for (Family,
 * Honeymoon…), experience themes what you do (Trekking, Camping…), attraction themes what
 * kind of place it is (Waterfalls, Viewpoints…). Adding a theme to one list leaves the
 * others alone, and the same name in two lists is two separate themes. All three are one
 * `content_settings` row (`themes.lists`), edited on one Admin → Themes screen.
 *
 * The single shared list above (`themes`) stays stored and unchanged until this work is
 * deployed: the live site's older code reads it.
 */
export type ThemeKind = "tours" | "experiences" | "attractions" | "cabs";
export const THEME_KINDS: readonly ThemeKind[] = ["tours", "experiences", "attractions", "cabs"];

/** A theme in the experience or attraction list: no "Page title wording" (only tours have theme pages). */
const plainTheme = theme.omit({ wording: true });

/** Gives new themes (no id yet) an id from their name, unique within their own list. */
function listWithIds(value: unknown) {
  if (!Array.isArray(value)) return value;
  return (withIds({ themes: value }) as { themes: unknown[] }).themes;
}

/** One list: at most 100, no two with the same name or id. */
function themeList<T extends z.ZodType<{ id: string; name: string }>>(item: T) {
  return z.preprocess(
    listWithIds,
    z
      .array(item)
      .max(100, "At most 100 themes.")
      .superRefine((list, ctx) => {
        const names = new Set<string>();
        const ids = new Set<string>();
        list.forEach((t, i) => {
          const key = t.name.trim().toLowerCase();
          if (names.has(key)) ctx.addIssue({ code: "custom", path: [i, "name"], message: "Another theme in this list already has this name." });
          names.add(key);
          if (ids.has(t.id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: "Two themes in this list share this id." });
          ids.add(t.id);
        });
      }),
  );
}

/**
 * Trip types for cabs ("Outstation", "Airport transfers"…, named "Cab types" in the code): the filter chips on a destination's Cabs page,
 * a fourth list (client decision, 17 Dec 2026). It starts with the six fixed types cabs had
 * before (src/content/cabs/types.ts), with the same ids, so a cab keeps its type when it moves
 * to this list. A record saved before then has no `cabs` yet: it gets the starting six.
 */
export const defaultCabTypes: Theme[] = CAB_TYPES.map(({ id, label }) => ({ id, name: label }));

export const themeListsSchema = z.object({
  tours: themeList(theme),
  experiences: themeList(plainTheme),
  attractions: themeList(plainTheme),
  cabs: themeList(plainTheme).default(defaultCabTypes),
});
export type ThemeLists = z.infer<typeof themeListsSchema>;

/**
 * Experience themes merged into another when the lists were split (user's decision, 15 Dec
 * 2026): "Culture & food" became "Food & culture" in the experience list. A tick of the old
 * id on an experience, or in a tour's Things to do themes, means the new one.
 */
export const MERGED_EXPERIENCE_THEMES: Readonly<Record<string, string>> = { culture: "food" };

/** Experience theme ticks with merged ids replaced and repeats dropped, order kept. */
export const mergeExperienceThemes = (ids: readonly string[]) => [...new Set(ids.map((id) => MERGED_EXPERIENCE_THEMES[id] ?? id))];

const named = (id: string) => {
  const t = defaultThemes.themes.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown starting theme "${id}"`);
  return { id: t.id, name: t.name };
};

/**
 * The starting lists (agreed 15 Dec 2026): each list holds what its pages use today, so
 * every page looks the same after the split, with the same ids (theme page addresses stay).
 * - tours: the 10 themes tours tick;
 * - experiences: the 5 experiences tick, the ones the "Show on both" tours bring to the
 *   Things to do page, and Walks & treks ("Culture & food" merged into "Food & culture");
 * - attractions: Meghalaya's own attraction themes, the only ones so far.
 */
export const defaultThemeLists: ThemeLists = {
  tours: ["waterfalls", "trekking", "honeymoon", "family", "adventure", "camping", "culture", "water", "views", "village"].map(named),
  experiences: ["family", "adventure", "walks", "water", "views", "village", "food", "night"].map(named),
  attractions: [
    { id: "waterfalls", name: "Waterfalls" },
    { id: "root-bridges", name: "Living root bridges" },
    { id: "rivers-lakes", name: "Rivers & lakes" },
    { id: "viewpoints", name: "Viewpoints" },
    { id: "sacred", name: "Sacred forests" },
  ],
  cabs: defaultCabTypes,
};
