#!/usr/bin/env node
/**
 * Writes src/content/upload-sizes.json: for every original photo of the old WordPress site
 * (dev/old-image-urls.txt, its uploads folder copied 19 Dec 2026), the smaller copies WordPress
 * made of it, as "WxH". The website shows those photos at their own address and offers these
 * copies to smaller screens (src/ui/upload-photos.ts, dev/HANDOFF-images.md), instead of
 * resizing them through /_next/image.
 *
 * Keys are the address after "/wp-content/uploads/" ("2021/02/Seven-Sister-Falls.jpeg").
 * Only copies with the same shape as the photo are kept: WordPress's 150×150 thumbnails and
 * other cropped sizes would show a different picture. A "-scaled" original (WordPress's
 * shrunk copy of a very large upload) gets the copies made from its base name.
 *
 * Re-run after the address list changes: node scripts/build-upload-sizes.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PREFIX = "/wp-content/uploads/";
const PHOTO = /\.(jpe?g|png|webp|gif)$/i;
const COPY = /^(.*)-(\d+)x(\d+)(\.[a-z0-9]+)$/i;
/** How far a copy's shape may differ from the photo's (rounding in WordPress's sizes). */
const SHAPE_TOLERANCE = 0.03;

const lines = (await readFile(path.join(ROOT, "dev/old-image-urls.txt"), "utf8"))
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l.startsWith(PREFIX) && PHOTO.test(l))
  .map((l) => l.slice(PREFIX.length));

const all = new Set(lines);
/** Copies by the original they were made from ("2021/02/Seven-Sister-Falls.jpeg"). */
const copies = new Map();
for (const line of lines) {
  const m = COPY.exec(line);
  // "Photo-2-1024x768.jpg" is a copy only when "Photo-2.jpg" (or its -scaled form) is in the list too.
  if (!m) continue;
  const original = `${m[1]}${m[4]}`;
  const scaled = `${m[1]}-scaled${m[4]}`;
  const of = all.has(original) ? original : all.has(scaled) ? scaled : null;
  if (!of) continue;
  if (!copies.has(of)) copies.set(of, []);
  copies.get(of).push({ w: Number(m[2]), h: Number(m[3]) });
}

const out = {};
let dropped = 0;
for (const [original, list] of [...copies].sort(([a], [b]) => a.localeCompare(b))) {
  // The largest copy is always a plain shrink of the photo: its shape is the photo's.
  const largest = list.reduce((a, b) => (b.w > a.w ? b : a));
  const shape = largest.w / largest.h;
  const kept = list
    .filter((c) => Math.abs(c.w / c.h - shape) / shape <= SHAPE_TOLERANCE)
    .sort((a, b) => a.w - b.w)
    .filter((c, i, arr) => i === 0 || c.w !== arr[i - 1].w);
  dropped += list.length - kept.length;
  if (kept.length) out[original] = kept.map((c) => `${c.w}x${c.h}`);
}

// A "-scaled" photo next to its full-size original shares the original's copies.
for (const line of lines) {
  const m = /^(.*)-scaled(\.[a-z0-9]+)$/i.exec(line);
  const base = m && `${m[1]}${m[2]}`;
  if (base && out[base] && !out[line]) out[line] = out[base];
}

await writeFile(path.join(ROOT, "src/content/upload-sizes.json"), `${JSON.stringify(out)}\n`);
console.log(`upload sizes: ${Object.keys(out).length} photos with smaller copies, ${dropped} cropped copies left out`);
