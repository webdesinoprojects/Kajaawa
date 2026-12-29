/**
 * Gallery photos as the admin screens see them. Safe for the browser.
 */
import type { Paged } from "@/server/utils/list-query";
import type { MediaUsedOn } from "./media-admin.schema";

export type MediaKind = "upload" | "old_site";

/** One place a photo is used, for the "Used in …" list (with a link to edit it, when there is one). `on`: its "Used on" filter. */
export type MediaUse = { label: string; href: string | null; on: MediaUsedOn };

/** One photo. */
export type AdminMedia = {
  id: string;
  kind: MediaKind;
  /** The address content stores (/wp-content/uploads/…, or /media/… for the few files still there). */
  url: string;
  thumbnail: string;
  fileName: string;
  /** Description (alt text). Empty only on photos from before it was required. */
  alt: string;
  /** Optional title (tooltip and caption). */
  title: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  uploadedBy: string | null;
  /** "Edit own" staff may change only the photos they uploaded. null = an old site photo. */
  uploadedById: string | null;
  createdAt: string;
  updatedAt: string;
  /** Send back on save; a save is refused if the photo changed since. */
  version: string;
  /** How many places use it (grid); the edit screen gets the list itself. */
  usedCount: number;
};

/** One page of the gallery. `usedOn`: how many photos each "Used on" filter has; null when uses were not read. */
export type MediaList = Paged<AdminMedia> & { usedOn: Record<MediaUsedOn, number> | null };

export type AdminMediaDetail = AdminMedia & { uses: MediaUse[] };

/** One file's result from an upload, so the screen can list what failed and why. */
export type UploadResult = { ok: true; media: AdminMedia } | { ok: false; fileName: string; message: string };
