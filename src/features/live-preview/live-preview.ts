/**
 * The admin's live preview (client request, 24 Dec 2026): the real page beside the editor,
 * drawn from what is typed and not saved yet. Shared by the editor and the page in the frame;
 * free of server-only imports.
 *
 * 1. The editor sends its unsaved data to `<ADMIN_API>/live-preview/<kind>/` (kept in memory
 *    for that person only, never saved).
 * 2. The frame shows `<ADMIN_BASE>/live-preview/<kind>/<id>/`: the website's own components.
 * 3. After each change the editor posts "refresh" to the frame, which re-reads the page and
 *    keeps its place.
 */

/** The page types with a live preview. */
export type PreviewKind = "tour" | "destination" | "attraction" | "taxi-package" | "cab-page" | "cars-page" | "page" | "blog" | "home" | "tours-page" | "attractions-page" | "things-page" | "hotel";

/** The frame's `name`: the page inside reads it as `window.name`. */
const FRAME_NAME = "kajaawa-live-preview";
export const PREVIEW_FRAME_NAME = FRAME_NAME;

/** Whether this page is inside the live preview (browser only). */
export const inPreviewFrame = () => typeof window !== "undefined" && window.name === FRAME_NAME && window.parent !== window;

/** Editor → frame. */
export type ToFrame =
  | { type: "kajaawa-preview:refresh"; seq: number }
  /** Scroll to a part of the page (a CSS selector), and pick a package first if given. */
  | { type: "kajaawa-preview:show"; target?: string; pick?: number };

/** Frame → editor. */
export type FromFrame =
  | { type: "kajaawa-preview:ready" }
  | { type: "kajaawa-preview:shown"; seq: number }
  /** Something that would send, book or leave the page was stopped. */
  | { type: "kajaawa-preview:blocked"; what: "link" | "form" };

/**
 * Fired in the editor when staff pick one of several pages inside a section (a destination's theme
 * pages): `detail` = the section and what was picked in it.
 */
export const PREVIEW_CHOICE_EVENT = "kajaawa:preview-choice";
export type PreviewChoice = { section: string; key: string };

/** Fired in the editor when staff switch to another package (Itinerary, Stays): `detail` = its place in the list. */
export const PREVIEW_PICK_EVENT = "kajaawa:preview-pick";
