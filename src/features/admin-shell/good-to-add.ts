/**
 * What the forms' "Still missing" lists share (client request, 31 Dec 2026): things that are good to
 * add but never stop a save or publishing. Each form has its own list (`…-missing.ts` in its
 * feature). What publishing needs comes from the form's own check, not from here. A box that fills
 * itself in when empty (a page title made from the name) isn't missing. Safe for the browser.
 */
import { GALLERY_PHOTO_ADDRESS } from "@/ui/upload-photos";

/** One thing still to fill in. `path`: its field ("seo.description"), to jump to. */
export type MissingItem = { path: string; label: string; why: string };

/** What Google shows of a title and a description before it cuts them off, and what is too little to be useful. */
const TITLE = { min: 25, max: 60 };
const DESCRIPTION = { min: 70, max: 160 };

export const noText = (value: string | null | undefined) => !value?.trim();
export const noLines = (lines: readonly string[] | undefined) => !lines?.some((l) => l.trim());
export const noFaqs = (faqs: readonly { question: string }[] | undefined) => !faqs?.some((f) => f.question.trim());

/** `automatic`: the page makes its own title or description while the box is empty. An empty one that isn't is listed, unless publishing needs it (`needed`). */
export function googleItems(
  seo: { title?: string; description?: string },
  { titlePath = "seo.title", descriptionPath = "seo.description", automatic = {}, needed = {} }: { titlePath?: string; descriptionPath?: string; automatic?: { description?: boolean }; needed?: { description?: boolean } } = {},
): MissingItem[] {
  const items: MissingItem[] = [];
  const title = seo.title?.trim().length ?? 0;
  if (title && title < TITLE.min) items.push({ path: titlePath, label: "Longer Google title", why: `It has ${title} characters. ${TITLE.min} to ${TITLE.max} say more about the page.` });
  if (title > TITLE.max) items.push({ path: titlePath, label: "Shorter Google title", why: `It has ${title} characters. Google cuts it off after about ${TITLE.max}.` });
  const description = seo.description?.trim().length ?? 0;
  if (!description) {
    if (!automatic.description && !needed.description) items.push({ path: descriptionPath, label: "Google description", why: "The text under the title in Google. It helps people click." });
  } else if (description < DESCRIPTION.min) items.push({ path: descriptionPath, label: "Longer Google description", why: `It has ${description} characters. ${DESCRIPTION.min} to ${DESCRIPTION.max} use the space Google gives.` });
  else if (description > DESCRIPTION.max) items.push({ path: descriptionPath, label: "Shorter Google description", why: `It has ${description} characters. Google cuts it off after about ${DESCRIPTION.max}.` });
  return items;
}

const MIN_PHOTOS = 3;
/** With no photo at all, publishing asks for one. */
export function photoCountItem(path: string, count: number): MissingItem[] {
  return count > 0 && count < MIN_PHOTOS ? [{ path, label: "More photos", why: `It has ${count}. At least ${MIN_PHOTOS} give visitors a better idea.` }] : [];
}

/** Films, their still, and the share photo (only in link previews) need no description. */
const SKIP = new Set(["poster", "seo"]);
const isPhoto = (v: unknown): v is string => typeof v === "string" && GALLERY_PHOTO_ADDRESS.test(v) && !/\.(mp4|webm)$/i.test(v);

/**
 * The photos in a form's data without a description of their own, with their field. They may still
 * have one in the Gallery, which the page then uses. `skip`: top-level fields not edited in this form.
 */
export function photosWithoutText(data: object, skip: readonly string[] = []): { path: string; src: string }[] {
  const found: { path: string; src: string }[] = [];
  const walk = (value: unknown, path: string) => {
    if (isPhoto(value)) found.push({ path, src: value });
    if (!value || typeof value !== "object") return;
    const photo = value as { src?: unknown; alt?: unknown };
    if (isPhoto(photo.src)) {
      if (typeof photo.alt !== "string" || !photo.alt.trim()) found.push({ path, src: photo.src });
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      if (SKIP.has(key) || (!path && skip.includes(key))) continue;
      walk(child, path ? `${path}.${key}` : key);
    }
  };
  walk(data, "");
  return found;
}

export function photoTextItem(photos: readonly { path: string }[]): MissingItem[] {
  const first = photos[0];
  if (!first) return [];
  return [{ path: first.path, label: photos.length === 1 ? "Description of 1 photo" : `Descriptions of ${photos.length} photos`, why: "Helps Google and blind visitors understand the photos. Type it here or in the Gallery." }];
}
