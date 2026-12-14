/**
 * Labels ("Popular", "Recommended", "New tours"…): one shared list, edited on Admin →
 * Labels. Tours, experiences and attractions tick labels from it; each destination
 * section ("Top tours", "Top attractions", "Top things to do") shows the items that
 * carry the label its editor chose; a label with `badge` on is shown on cards.
 *
 * Items store label ids, so renaming a label changes it everywhere. A deleted label is
 * ignored wherever it is still ticked, and a section that used it shows Popular. Safe
 * for the browser (the editors use it too).
 */
import { z } from "zod";

/** The label every section falls back to; it can't be deleted. */
export const POPULAR = "popular";
export const RECOMMENDED = "recommended";
export const TOP_RATED = "top-rated";

const ID = /^[a-z0-9-]+$/;

/** "New tours!" → "new-tours". */
export const labelIdFrom = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "label";

const label = z.object({
  id: z.string().regex(ID),
  name: z.string().trim().min(1, "Give the label a name.").max(40, "At most 40 characters."),
  /** Shown as a small badge on the photo of the cards that carry it. */
  badge: z.boolean().default(false),
});
export type Label = z.infer<typeof label>;

/**
 * A new label typed in the admin has no id yet: it gets one from its name (made unique).
 * Ids never change after that, so renaming keeps every tick.
 */
function withIds(value: unknown) {
  if (!value || typeof value !== "object" || !Array.isArray((value as { labels?: unknown }).labels)) return value;
  const list = (value as { labels: { id?: unknown; name?: unknown }[] }).labels;
  const taken = new Set(list.map((l) => l?.id).filter((id): id is string => typeof id === "string" && ID.test(id)));
  return {
    ...value,
    labels: list.map((l) => {
      if (!l || typeof l !== "object" || (typeof l.id === "string" && l.id)) return l;
      const base = labelIdFrom(String(l.name ?? ""));
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return { ...l, id };
    }),
  };
}

export const labelsSchema = z.preprocess(
  withIds,
  z
    .object({ labels: z.array(label).max(50, "At most 50 labels.") })
    .superRefine(({ labels }, ctx) => {
      if (!labels.some((l) => l.id === POPULAR)) ctx.addIssue({ code: "custom", path: ["labels"], message: "“Popular” can't be deleted: sections fall back to it." });
      const names = new Map<string, number>();
      labels.forEach((l, i) => {
        const key = l.name.trim().toLowerCase();
        if (names.has(key)) ctx.addIssue({ code: "custom", path: ["labels", i, "name"], message: "Another label already has this name." });
        names.set(key, i);
      });
      const ids = new Set<string>();
      labels.forEach((l, i) => {
        if (ids.has(l.id)) ctx.addIssue({ code: "custom", path: ["labels", i, "id"], message: "Two labels share this id." });
        ids.add(l.id);
      });
    }),
);
export type LabelsSettings = z.infer<typeof labelsSchema>;

/**
 * The starting list. "New" and "Top rated" were the experiences' old badges, so they
 * show as badges; Popular and Recommended start without one, so cards look as before.
 */
export const defaultLabels: LabelsSettings = {
  labels: [
    { id: POPULAR, name: "Popular", badge: false },
    { id: RECOMMENDED, name: "Recommended", badge: false },
    { id: "new", name: "New", badge: true },
    { id: "top-rated", name: "Top rated", badge: true },
  ],
};

/** The ticked ids that are still in the list, in the list's order. */
export function knownLabels(ticked: readonly string[], list: readonly Label[]): string[] {
  const on = new Set(ticked);
  return list.filter((l) => on.has(l.id)).map((l) => l.id);
}

/** The badge a card shows: the first ticked label (in the list's order) with its badge on. */
export function badgeOf(ticked: readonly string[], list: readonly Label[]): string | undefined {
  const on = new Set(ticked);
  return list.find((l) => l.badge && on.has(l.id))?.name;
}

/** A section's label, or Popular if it was deleted. */
export function sectionLabel(id: string | undefined, list: readonly Label[]): string {
  return id && list.some((l) => l.id === id) ? id : POPULAR;
}
