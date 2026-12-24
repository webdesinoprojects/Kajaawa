import "server-only";
import { GALLERY_PHOTO_ADDRESS } from "@/ui/upload-photos";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { getDb } from "@/server/db/prisma";
import type { PhotoTextMap } from "@/ui/photo-text";

/**
 * The Gallery's descriptions and titles as the website reads them (image SEO): every
 * photo that has either, by its address; and each admin upload's size. Cached and tagged `media`; any change to a
 * photo's text (upload, edit, delete) expires it, so pages show the new text on their
 * next visit.
 */
export const MEDIA_TAG = "media";

async function galleryPhotoText(): Promise<PhotoTextMap> {
  "use cache";
  cacheLife("hours");
  cacheTag(MEDIA_TAG);
  const rows = await getDb().media.findMany({
    where: { OR: [{ alt: { not: "" } }, { title: { not: "" } }, { kind: "upload" }] },
    select: { url: true, alt: true, title: true, kind: true, width: true, height: true },
  });
  // Admin uploads also carry their width and height: the pages work out their smaller copies from them (upload-photos.ts).
  return Object.fromEntries(
    rows.map((r) => [r.url, { alt: r.alt, title: r.title, ...(r.kind === "upload" && r.width && r.height ? { size: { width: r.width, height: r.height } } : {}) }]),
  );
}

/** After a photo's text changes: pages pick it up on their next visit. */
export function refreshPhotoText(): void {
  revalidateTag(MEDIA_TAG, { expire: 0 });
}

/** A photo address as content stores it: an upload at /wp-content/uploads/… (or a /media/ file). */
const PHOTO = GALLERY_PHOTO_ADDRESS;
/** Background films are saved beside the photos (/images/….mp4) but aren't photos. */
const FILM = /\.(mp4|webm)$/i;

/**
 * Every photo address found anywhere in `data` (any mix of objects, lists, maps and
 * strings), once each, in the order they appear.
 */
export function photoUrlsIn(data: unknown): string[] {
  const urls = new Set<string>();
  const seen = new Set<object>();
  const walk = (value: unknown, depth: number) => {
    if (typeof value === "string") {
      if (PHOTO.test(value) && !FILM.test(value)) urls.add(value);
      return;
    }
    if (!value || typeof value !== "object" || depth > 30 || seen.has(value)) return;
    seen.add(value);
    const items = Array.isArray(value) ? value : value instanceof Map || value instanceof Set ? [...value.values()] : Object.values(value);
    for (const item of items) walk(item, depth + 1);
  };
  walk(data, 0);
  return [...urls];
}

/**
 * The Gallery text for the photos found anywhere in `data` (e.g. a tour and its related
 * cards). Only those photos, so a page carries the text of its own photos and not the
 * whole Gallery's.
 */
export async function photoTextFor(data: unknown): Promise<PhotoTextMap> {
  const urls = photoUrlsIn(data);
  if (!urls.length) return {};
  const all = await galleryPhotoText();
  return Object.fromEntries(urls.flatMap((u) => (all[u] ? [[u, all[u]]] : [])));
}

/**
 * A page's share photo (the picture in link previews, `og:image`) with its description
 * (`og:image:alt`): the page's own, else the photo's Gallery description, else none.
 */
export async function sharePhoto(src: string, ownAlt?: string | null): Promise<{ url: string; alt?: string }> {
  const alt = ownAlt?.trim() || (await photoTextFor(src))[src]?.alt;
  return { url: src, ...(alt && { alt }) };
}
