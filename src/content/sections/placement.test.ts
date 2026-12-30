import assert from "node:assert/strict";
import { test } from "node:test";
import { insertAdded, moveAdded, placeAdded } from "./placement";
import type { AddedSection } from "./schema";

const s = (id: string, after: string): AddedSection => ({ id, after, show: true, kind: "cards", title: id, cards: [], text: [] });
const slots = { order: ["top", "film", "row-a"], rest: "row-a" };
const shape = (list: AddedSection[] | null) => list?.map((x) => `${x.after}:${x.id}`).join(" ");

test("a section whose place is gone goes to the rest gap, with its saved index", () => {
  const placed = placeAdded([s("x", "row-gone"), s("y", "top")], slots);
  assert.deepEqual(placed.get("row-a")!.map((p) => [p.section.id, p.index]), [["x", 0]]);
  assert.deepEqual(placed.get("top")!.map((p) => [p.section.id, p.index]), [["y", 1]]);
});
test("inserts between two sections of one gap", () => {
  assert.equal(shape(insertAdded([s("a", "film"), s("b", "film")], slots, "film", 1, s("new", ""))), "film:a film:new film:b");
});
test("moves past a neighbour, then into the next gap, and stops at the ends", () => {
  const list = [s("a", "film"), s("b", "film")];
  assert.equal(shape(moveAdded(list, slots, "a", 1)), "film:b film:a");
  assert.equal(shape(moveAdded(list, slots, "b", 1)), "film:a row-a:b");
  assert.equal(shape(moveAdded(list, slots, "a", -1)), "top:a film:b");
  assert.equal(moveAdded([s("a", "top")], slots, "a", -1), null);
  assert.equal(moveAdded([s("a", "row-a")], slots, "a", 1), null);
});
