import assert from "node:assert/strict";
import { test } from "node:test";
import { eachOnce, takeTurns } from "./take-turns";

test("groups take turns, and a longer one fills the end", () => {
  assert.deepEqual(takeTurns([["a1", "a2", "a3"], ["b1"], ["c1", "c2"]]), ["a1", "b1", "c1", "a2", "c2", "a3"]);
});

test("nothing to mix gives nothing", () => {
  assert.deepEqual(takeTurns([]), []);
  assert.deepEqual(takeTurns([[], []]), []);
});

test("one in several groups stays where it first comes", () => {
  assert.deepEqual(eachOnce(takeTurns([["a", "both"], ["both", "b"]]), (x) => x), ["a", "both", "b"]);
});
