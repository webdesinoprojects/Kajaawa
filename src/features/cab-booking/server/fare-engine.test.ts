import assert from "node:assert/strict";
import { test } from "node:test";
import { kmIncluded } from "./fare-engine";

test("km included: the route's km per day × days on multi-day round trips", () => {
  const shillong = { distanceKm: 100, kmPerDay: 180 };
  assert.equal(kmIncluded(shillong, "oneway"), 100);
  assert.equal(kmIncluded(shillong, "round", 1), 200);
  assert.equal(kmIncluded(shillong, "round", 3), 540);
});

test("km included: never less than there and back", () => {
  assert.equal(kmIncluded({ distanceKm: 500, kmPerDay: 180 }, "round", 2), 1000);
});

test("km included: a route with no km per day keeps there and back once", () => {
  assert.equal(kmIncluded({ distanceKm: 100 }, "round", 5), 200);
});
