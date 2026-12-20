#!/usr/bin/env node
/**
 * Writes src/content/old-photo-files.json: each photo address of the old WordPress site
 * (dev/old-image-urls.txt, after "/wp-content/uploads/") → the same photo's file in
 * public/media. src/proxy.ts uses it only where the old uploads folder isn't served (npm run
 * dev, or a server without the nginx rule): an exact old address, or one of its smaller
 * copies, is sent to that file with a 301. Any other /wp-content/uploads/ address (a photo
 * uploaded in the admin) is never redirected: it is served from the folder itself
 * (dev/HANDOFF-images.md, step 4, 19 Dec 2026).
 *
 * A name is matched exactly, else ignoring capitals (some content names a photo with other
 * capitals than its file). Runs before every build; re-run after public/media or the address
 * list changes: node scripts/build-media-manifest.mjs
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA = path.join(ROOT, "public/media");
const PREFIX = "/wp-content/uploads/";
const COPY = /-\d+x\d+(\.[a-z0-9]+)$/i;

/** Our files by name, and by name in small letters. */
const byName = new Map();
const byLower = new Map();
for (const dir of (await readdir(MEDIA, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  for (const name of (await readdir(path.join(MEDIA, dir))).sort()) {
    if (!/\.(jpe?g|png|webp|gif|avif|svg)$/i.test(name)) continue;
    if (!byName.has(name)) byName.set(name, `/media/${dir}/${name}`);
    if (!byLower.has(name.toLowerCase())) byLower.set(name.toLowerCase(), `/media/${dir}/${name}`);
  }
}

const files = {};
const lines = (await readFile(path.join(ROOT, "dev/old-image-urls.txt"), "utf8")).split(/\r?\n/).map((l) => l.trim());
for (const line of lines) {
  if (!line.startsWith(PREFIX)) continue;
  const key = line.slice(PREFIX.length);
  // Only the originals: the proxy strips "-300x200" / "-scaled" before looking up.
  if (COPY.test(key) && lines.includes(line.replace(COPY, "$1"))) continue;
  const name = key.slice(key.lastIndexOf("/") + 1).replace(/-scaled(\.[a-z0-9]+)$/i, "$1");
  const local = byName.get(name) ?? byLower.get(name.toLowerCase());
  if (local) files[key] = local;
}
await writeFile(path.join(ROOT, "src/content/old-photo-files.json"), `${JSON.stringify(files, null, 1)}\n`);
console.log(`old photo files: ${Object.keys(files).length} old addresses have a file in public/media`);
