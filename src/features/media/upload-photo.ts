/**
 * Sends one photo to the gallery from the browser. Used by the Gallery screen, and by
 * the photo fields of the editors (MOVE_PLAN.md 13.1, part B).
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import type { ApiBody } from "@/server/utils/api-response";
import { MAX_PHOTO_BYTES } from "./media-admin.schema";
import type { AdminMedia, UploadResult } from "./media-admin.types";

export const MEDIA_API = `${ADMIN_API}/media/`;

export async function uploadPhoto(file: File): Promise<UploadResult> {
  const failed = (message: string): UploadResult => ({ ok: false, fileName: file.name, message });
  // Checked here to save sending a file the server will refuse; it checks again.
  if (file.size > MAX_PHOTO_BYTES) return failed(`Over ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Make the photo smaller and try again.`);
  const form = new FormData();
  form.append("file", file);
  try {
    const res = await fetch(MEDIA_API, { method: "POST", body: form, signal: AbortSignal.timeout(90_000) });
    const reply = (await res.json()) as ApiBody<AdminMedia>;
    if (reply.ok) return { ok: true, media: reply.data! };
    if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
    return failed(reply.error.message);
  } catch {
    return failed("Couldn't reach the server. Try again.");
  }
}
