import assert from "node:assert/strict";
import { test } from "node:test";
import { originalPhotoFor } from "./old-photos";

const COPY = "/media/pages/Taxi-route-kaga-scaled.jpg";
const ORIGINAL = "/wp-content/uploads/2026/01/Taxi-route-kaga-scaled.jpg";

test("a leftover copy, resized or not, goes to the original photo", () => {
  assert.equal(originalPhotoFor(COPY, null), ORIGINAL);
  assert.equal(originalPhotoFor("/_next/image/", COPY), ORIGINAL);
});

test("a resized WordPress photo goes to that photo", () => {
  assert.equal(originalPhotoFor("/_next/image/", ORIGINAL), ORIGINAL);
  assert.equal(originalPhotoFor("/_next/image", ORIGINAL), ORIGINAL);
});

test("everything else is left alone", () => {
  assert.equal(originalPhotoFor("/media/video/home.mp4", null), null);
  assert.equal(originalPhotoFor("/_next/image/", "/images/logo.png"), null);
  assert.equal(originalPhotoFor("/_next/image/", "https://example.com/wp-content/uploads/x.jpg"), null);
  assert.equal(originalPhotoFor("/_next/image/", "//example.com/wp-content/uploads/x.jpg"), null);
  assert.equal(originalPhotoFor("/_next/image/", null), null);
});
