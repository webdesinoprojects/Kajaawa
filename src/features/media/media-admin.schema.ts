/**
 * The photo gallery's rules and what the admin sends (MOVE_PLAN.md 13.1). Safe for the
 * browser: the upload screen checks the same limits before sending, the server checks again.
 */
import { z } from "zod";

/** At most 10 MB a photo (also the Cloudinary free plan's limit). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** At most 20 photos chosen at once. */
export const MAX_PHOTOS_AT_ONCE = 20;
/** What the file picker offers. The server decides by the file's bytes, not this. */
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";
export const PHOTO_TYPES_TEXT = "JPG, PNG, WebP or iPhone HEIC";

/** Gallery filters (the list's tabs). */
export const MEDIA_FILTERS = ["uploaded", "old_site", "unused", "no_alt"] as const;
export type MediaFilter = (typeof MEDIA_FILTERS)[number];
export const MEDIA_FILTER_LABELS: Record<MediaFilter, string> = { uploaded: "Uploaded", old_site: "Old site photos", unused: "Not used", no_alt: "No description" };

/** Photos per gallery page. */
export const GALLERY_PAGE_SIZE = 30;

/**
 * What a photo says about itself, for screen readers and search engines (image SEO).
 * The description (alt text) is required; the title is optional.
 */
export const ALT_MAX = 300;
export const TITLE_MAX = 200;
export const ALT_HINT = "Say what the photo shows, in a plain sentence, e.g. “Nohkalikai Falls plunging into a green pool, Cherrapunji”. Name the place. About 8 to 15 words; no “photo of”, no keyword lists.";
export const TITLE_HINT = "Optional. A short name, e.g. “Nohkalikai Falls”. Shown when the photo is pointed at, and as its caption where a page shows captions.";
/** Hint for the file itself, shown where photos are uploaded: search engines read the file name a little. */
export const FILE_NAME_HINT = "Name files after what they show before uploading, e.g. nohkalikai-falls.jpg, not IMG_2034.jpg: the name becomes part of the photo's address.";

export const photoTextSchema = z.object({
  alt: z.string().trim().min(1, "Describe the photo: search engines and screen readers need it.").max(ALT_MAX, `At most ${ALT_MAX} characters.`),
  title: z.string().trim().max(TITLE_MAX, `At most ${TITLE_MAX} characters.`).default(""),
});
export type PhotoText = z.infer<typeof photoTextSchema>;

/** PATCH a photo: its name in the gallery, its description and title. `version` is the one it was opened with. */
export const saveMediaSchema = photoTextSchema.extend({
  fileName: z.string().trim().min(1, "Give the photo a name.").max(200, "At most 200 characters."),
  version: z.iso.datetime("Bad version. Reload the page and try again."),
});
export type SaveMedia = z.infer<typeof saveMediaSchema>;

/** The name a photo starts with: the file's name without its extension, tidied. */
export function nameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "photo").slice(0, 200);
}

/**
 * A small version of a photo for the admin's grids. Cloudinary photos get a resized copy
 * from Cloudinary itself; old-site photos go through Next.js's own image resizer.
 */
export function thumbnailUrl(url: string, width = 400): string {
  const cloud = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/.exec(url);
  if (cloud) return `${cloud[1]}c_fill,w_${width},h_${Math.round((width * 3) / 4)},f_auto,q_auto/${cloud[2]}`;
  return `/_next/image/?url=${encodeURIComponent(url)}&w=${width}&q=70`;
}
