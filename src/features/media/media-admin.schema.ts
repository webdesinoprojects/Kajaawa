/**
 * The photo gallery's rules and what the admin sends (MOVE_PLAN.md 13.1). Safe for the
 * browser: the upload screen checks the same limits before sending, the server checks again.
 */
import { z } from "zod";
import { isUploadPath, uploadSrcFor } from "@/ui/upload-photos";

/** At most 10 MB a photo. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** At most 10 MB a background film: it loads on every visit, and nginx takes about 11 MB a request. */
export const MAX_FILM_BYTES = 10 * 1024 * 1024;
export const FILM_ACCEPT = "video/mp4,video/webm,.mp4,.webm";
export const FILM_TOO_BIG = `Over ${MAX_FILM_BYTES / 1024 / 1024} MB. Make the film shorter or smaller and try again.`;
/** At most 100 photos chosen at once, uploaded or picked from the gallery (client request, 26 Dec 2026; it was 20). */
export const MAX_PHOTOS_AT_ONCE = 100;
/** What the file picker offers. The server decides by the file's bytes, not this. */
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";
export const PHOTO_TYPES_TEXT = "JPG, PNG, WebP or iPhone HEIC";

/**
 * The Gallery screen's own upload box takes WebP photos only (client request, 20 Dec 2026). A
 * photo field's "Upload" in an editor (cards, page photos…) still takes every type above.
 */
export const GALLERY_ACCEPT = "image/webp,.webp";
export const GALLERY_TYPES_TEXT = "WebP photos only";
export const GALLERY_WEBP_ONLY = "The Gallery takes WebP photos only. Save the photo as .webp and try again.";
/** True when a chosen file looks like WebP by its name or type (the server checks its bytes). */
export const looksWebp = (file: { name: string; type: string }) => file.type === "image/webp" || /\.webp$/i.test(file.name);

/** Gallery filters (the list's tabs). */
export const MEDIA_FILTERS = ["uploaded", "old_site", "unused", "no_alt"] as const;
export type MediaFilter = (typeof MEDIA_FILTERS)[number];
export const MEDIA_FILTER_LABELS: Record<MediaFilter, string> = { uploaded: "Uploaded", old_site: "Old site photos", unused: "Not used", no_alt: "No description" };

/**
 * "Used on": the part of the site a photo is on (client request, 29 Dec 2026). Never typed in:
 * worked out from the saved content (server/media-usage.ts), so a photo on a hotel and on a
 * tour is in both, and one used nowhere is in none (the "Not used" tab has it).
 */
export const MEDIA_USED_ON = ["hotels", "tours", "destinations", "attractions", "cabs", "blog", "pages"] as const;
export type MediaUsedOn = (typeof MEDIA_USED_ON)[number];
export const MEDIA_USED_ON_LABELS: Record<MediaUsedOn, string> = {
  hotels: "Hotels",
  tours: "Tours & experiences",
  destinations: "Destinations",
  attractions: "Attractions",
  cabs: "Cabs & taxi packages",
  blog: "Blog",
  pages: "Home & other pages",
};
/** The `on` value of a list's address; anything unknown = no filter. */
export const parseUsedOn = (value: unknown): MediaUsedOn | null => MEDIA_USED_ON.find((on) => on === value) ?? null;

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
 * A small version of a photo for the admin's grids: for photos in the uploads folder, their
 * smallest copy at least `width` wide (WordPress's, or ours from `size`); anything else goes
 * through Next.js's own image resizer.
 */
export function thumbnailUrl(url: string, width = 400, size?: { width: number; height: number }): string {
  if (isUploadPath(url)) return uploadSrcFor(url, width, size);
  return `/_next/image/?url=${encodeURIComponent(url)}&w=${width}&q=70`;
}
