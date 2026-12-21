/**
 * Photos at the old WordPress addresses (/wp-content/uploads/YYYY/MM/<name>) are shown at
 * that very address, never through /_next/image, so Google Images keeps ranking them as
 * before (dev/HANDOFF-images.md, 19 Dec 2026). Smaller screens get the smaller copies
 * WordPress made of each photo (<name>-768x512.jpg…), listed in upload-sizes.json
 * (scripts/build-upload-sizes.mjs). Safe for the browser.
 */
import type { ImageLoader } from "next/image";
import sizes from "@/content/upload-sizes.json";

export const UPLOADS_PREFIX = "/wp-content/uploads/";

/**
 * Photos uploaded since 21 Dec 2026, in the client's address style: /images/red-fort-i101.webp
 * (name from the photo's title, else its file name, plus the photo code; always WebP), with
 * their smaller copies beside them (/images/red-fort-i101-768x480.webp). Earlier uploads keep
 * their /wp-content/uploads/… addresses.
 */
export const IMAGES_PREFIX = "/images/";

/**
 * A photo address the site accepts in content: our uploads (old site's and new, at
 * /wp-content/uploads/…) or the few files still in /media/ (our own video poster).
 * Cloudinary was dropped on 19 Dec 2026 (nothing had been uploaded there).
 */
export const GALLERY_PHOTO_ADDRESS = /^(\/wp-content\/uploads\/|\/images\/|\/media\/)/;
export const GALLERY_PHOTO_MESSAGE = "Choose a photo from the gallery, or use an address starting /images/ or /wp-content/uploads/.";

type Copy = { width: number; src: string };

const table = sizes as Record<string, string[]>;

/**
 * The widths of the smaller copies made of a photo uploaded in the admin (19 Dec 2026), the
 * same as WordPress's standard sizes; only those narrower than the photo. Their height keeps
 * the photo's shape. The upload (server) and the pages (browser) both use this, so the pages
 * know which copies exist from the photo's width and height alone.
 */
export const UPLOAD_COPY_WIDTHS = [300, 768, 1024, 1536, 2048] as const;

export function uploadCopySizes(width: number, height: number): { width: number; height: number }[] {
  return UPLOAD_COPY_WIDTHS.filter((w) => w < width).map((w) => ({ width: w, height: Math.max(1, Math.round((height * w) / width)) }));
}

/** The old site's smaller copies of a photo (WordPress's, from the size list); none for admin uploads. */
export function knownUploadCopies(src: string): { width: number; height: number }[] {
  if (!src.startsWith(UPLOADS_PREFIX)) return [];
  const key = src.slice(UPLOADS_PREFIX.length).replace(/[?#].*$/, "");
  return (table[key] ?? []).map((size) => {
    const [width, height] = size.split("x").map(Number);
    return { width: width!, height: height! };
  });
}

/** True for a photo uploaded to our own site: at an old-style address, or under /images/ (21 Dec 2026). */
export function isUploadPath(src: unknown): src is string {
  return typeof src === "string" && (src.startsWith(UPLOADS_PREFIX) || src.startsWith(IMAGES_PREFIX));
}

/** "x/Road-kaga-scaled.jpg" + "768x346" → "x/Road-kaga-768x346.jpg": copies are named after the full-size name. */
const copyName = (src: string, size: string) => src.replace(/(-scaled)?(\.[a-z0-9]+)$/i, `-${size}$2`);

/**
 * The smaller copies of an uploads photo, narrowest first: WordPress's (old photos, from the
 * size list), else ours (admin uploads, from the photo's `size` in the Gallery); none when
 * neither is known.
 */
function copiesOf(src: string, size?: { width: number; height: number }): Copy[] {
  const key = src.slice(UPLOADS_PREFIX.length).replace(/[?#].*$/, "");
  // WordPress's size list only knows the old addresses.
  const known = src.startsWith(UPLOADS_PREFIX) ? table[key] : undefined;
  if (known) return known.map((s) => ({ width: Number(s.split("x")[0]), src: copyName(src, s) }));
  if (!size) return [];
  return uploadCopySizes(size.width, size.height).map((c) => ({ width: c.width, src: copyName(src, `${c.width}x${c.height}`) }));
}

/** The address to use for about `width` pixels: the narrowest copy at least that wide, else the photo itself. */
export function uploadSrcFor(src: string, width: number, size?: { width: number; height: number }): string {
  return copiesOf(src, size).find((c) => c.width >= width)?.src ?? src;
}

/**
 * A next/image loader that picks those copies, or null when the photo has none known (then
 * it is shown as it is, `unoptimized`).
 */
export function uploadLoader(src: string, size?: { width: number; height: number }): ImageLoader | null {
  const copies = copiesOf(src, size);
  if (!copies.length) return null;
  return ({ src: shown, width }) => copies.find((c) => c.width >= width)?.src ?? shown;
}
