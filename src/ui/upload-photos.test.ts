import assert from "node:assert/strict";
import { test } from "node:test";
import { uploadLoader, uploadSrcFor } from "./upload-photos";

const OLD = "/wp-content/uploads/2021/12/dawki-shnongpdeng-camping-5.jpg";
const SCALED = "/wp-content/uploads/2026/01/Taxi-route-kaga-scaled.jpg";
const NEW = "/images/raw-i104.webp";

test("an old photo's smaller copy is asked for by width and height", () => {
  assert.equal(uploadSrcFor(OLD, 200), `${OLD}?w=300&h=185`);
  assert.equal(uploadSrcFor(OLD, 400), `${OLD}?w=768&h=473`);
});

test("wider than every copy: the photo's own address", () => {
  assert.equal(uploadSrcFor(OLD, 1920), OLD);
});

test("a -scaled photo keeps its own name", () => {
  assert.equal(uploadSrcFor(SCALED, 300), `${SCALED}?w=300&h=300`);
});

test("a newer photo's copies follow from its size", () => {
  const load = uploadLoader(NEW, { width: 900, height: 600 })!;
  assert.equal(load({ src: NEW, width: 256 }), `${NEW}?w=300&h=200`);
  assert.equal(load({ src: NEW, width: 640 }), `${NEW}?w=768&h=512`);
  assert.equal(load({ src: NEW, width: 828 }), NEW);
});

test("no known copies: shown as it is", () => {
  assert.equal(uploadLoader(NEW), null);
  assert.equal(uploadSrcFor(NEW, 300), NEW);
});
