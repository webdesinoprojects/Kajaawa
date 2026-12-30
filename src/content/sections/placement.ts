import type { AddedSection } from "./schema";

/**
 * Where added sections show: `slots` are the page's own sections in page order, each a gap after
 * it. A section whose place is gone (its photo-card row was removed) goes to `rest`. The website and the
 * admin both use this, so they always agree. Pure.
 */
export type Slots = { order: readonly string[]; rest: string };
/** `index`: its place in the saved list, for the form's fields. */
export type Placed = { section: AddedSection; index: number };

export function placeAdded(added: readonly AddedSection[], { order, rest }: Slots): Map<string, Placed[]> {
  const out = new Map<string, Placed[]>(order.map((slot) => [slot, []]));
  added.forEach((section, index) => out.get(out.has(section.after) ? section.after : rest)?.push({ section, index }));
  return out;
}

/** The list as saved: page order, each section with the gap it is in. */
const flatten = (placed: Map<string, AddedSection[]>) => [...placed].flatMap(([after, list]) => list.map((s) => ({ ...s, after })));
const lists = (added: readonly AddedSection[], slots: Slots) => new Map([...placeAdded(added, slots)].map(([slot, list]) => [slot, list.map((p) => p.section)]));

/** Puts a new section in a gap, before the `at`-th one already there. */
export function insertAdded(added: readonly AddedSection[], slots: Slots, slot: string, at: number, section: AddedSection): AddedSection[] {
  const placed = lists(added, slots);
  placed.get(slot)?.splice(at, 0, section);
  return flatten(placed);
}

/** One step up or down the page: past the next added section, or into the next gap. Null at the end. */
export function moveAdded(added: readonly AddedSection[], slots: Slots, id: string, step: 1 | -1): AddedSection[] | null {
  const placed = lists(added, slots);
  const gaps = [...placed.keys()];
  const gap = gaps.findIndex((g) => placed.get(g)!.some((s) => s.id === id));
  if (gap < 0) return null;
  const list = placed.get(gaps[gap]!)!;
  const at = list.findIndex((s) => s.id === id);
  const [section] = list.splice(at, 1);
  if (at + step >= 0 && at + step <= list.length) list.splice(at + step, 0, section!);
  else {
    const next = gaps[gap + step];
    if (next === undefined) return null;
    placed.get(next)![step === 1 ? "unshift" : "push"](section!);
  }
  return flatten(placed);
}
