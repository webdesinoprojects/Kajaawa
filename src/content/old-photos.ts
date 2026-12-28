/**
 * The old site's photos exist twice on the server: at their WordPress address
 * (/wp-content/uploads/…, which every page uses) and as a leftover copy in public/media from
 * when the site was built. No page shows the copies (checked on the live site, 26 Dec 2026).
 * No server-only imports: src/proxy.ts uses this.
 */
import oldPhotoFiles from "./old-photo-files.json";

const UPLOADS = "/wp-content/uploads/";

/** Address after /wp-content/uploads/ → its copy in public/media (scripts/build-media-manifest.mjs). */
const copies = oldPhotoFiles as Record<string, string>;

/** Copies the list above doesn't name (a second copy of the same photo), with their WordPress address. */
const UNLISTED: Record<string, string> = {
  "/media/pages/Shillong-Airport-kaga-scaled.jpg": "2026/06/Shillong-Airport-kaga-scaled.jpg",
  "/media/pages/Taxi-route-kaga-scaled.jpg": "2026/01/Taxi-route-kaga-scaled.jpg",
  "/media/tours/Guwahati-to-Shillong-Road-kaga-scaled.jpg": "2026/03/Guwahati-to-Shillong-Road-kaga-scaled.jpg",
  "/media/tours/Shnongpdeng-Camping-2-kaga-scaled.jpg": "2021/12/Shnongpdeng-Camping-2-kaga-scaled.jpg",
};

/** Copy → WordPress address. Where a photo was uploaded twice: the full one, not "-scaled", else the first. */
const originals = new Map<string, string>(Object.entries(UNLISTED));
for (const [address, copy] of Object.entries(copies)) {
  const known = originals.get(copy);
  if (!known || (/-scaled\.[a-z]+$/i.test(known) && !/-scaled\.[a-z]+$/i.test(address))) originals.set(copy, address);
}

/**
 * The copy of an old photo, for where nothing serves the uploads folder (npm run dev). Only an
 * exact old address, or one of its smaller copies ("-768x512", "-scaled"): any other file there
 * (a photo uploaded in the admin) is served as it is (dev/HANDOFF-images.md, 19 Dec 2026).
 */
export function photoCopyFor(pathname: string): string | null {
  if (!pathname.startsWith(UPLOADS)) return null;
  const key = decoded(pathname.slice(UPLOADS.length));
  if (key === null) return null;
  const plain = key.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, "$1");
  return copies[key] ?? copies[plain] ?? copies[plain.replace(/(\.[a-z0-9]+)$/i, "-scaled$1")] ?? null;
}

/**
 * The WordPress address of the photo a leftover link shows, else null (our own files, such as
 * the home film and its poster). The link is the copy itself (/media/home/x.jpg), or Next.js's
 * resized version of it (/_next/image/?url=/media/home/x.jpg&w=1080&q=70). A resized version of
 * a WordPress address goes there too: only nginx serves that folder, so Next.js can't resize it.
 */
export function originalPhotoFor(pathname: string, resized: string | null): string | null {
  const isResized = /^\/_next\/image\/?$/.test(pathname);
  if (isResized && resized?.startsWith(UPLOADS)) return resized;
  const copy = isResized ? resized : decoded(pathname);
  const address = copy ? originals.get(copy) : undefined;
  return address ? `${UPLOADS}${address}` : null;
}

/** Null for a badly written address ("%E0%A4%A"), which would otherwise throw. */
function decoded(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}
