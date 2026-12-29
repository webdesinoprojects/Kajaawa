import { requireUserApi } from "@/features/auth/server/guards";
import { MAX_PHOTO_BYTES, MEDIA_FILTERS, parseUsedOn } from "@/features/media/media-admin.schema";
import { listMedia, uploadMedia } from "@/features/media/server/media.service";
import { ApiError } from "@/server/utils/api-error";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** The photo plus the form's own wrapping. */
const MAX_BODY_BYTES = MAX_PHOTO_BYTES + 64 * 1024;

/** GET ?status=uploaded|old_site|unused|all&q=…&on=hotels|tours|…&page=N: one page of the gallery, newest first; uses=0 leaves out where photos are used. Any staff member. */
export const GET = withErrorHandler(async (request: Request) => {
  await requireUserApi(request);
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listMedia(parseListQuery(params, MEDIA_FILTERS, "all"), { countUses: params.uses !== "0", usedOn: parseUsedOn(params.on) }));
});

/**
 * POST multipart form with one photo in `file`, its description in `alt` (required) and
 * its title in `title` (optional): adds it to the gallery. Several photos = several
 * requests. `only=webp` (the Gallery screen's upload box): WebP photos only. Any staff member.
 */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requireUserApi(request);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    throw new ApiError(413, "BAD_REQUEST", `Over ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Make the photo smaller and try again.`);
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw ApiError.badRequest("Send one photo as the form field \"file\".");
  const text = { alt: String(form?.get("alt") ?? ""), title: String(form?.get("title") ?? "") };
  return apiCreated(await uploadMedia(user, file, text, { webpOnly: form?.get("only") === "webp" }), "Added to the gallery.");
});
