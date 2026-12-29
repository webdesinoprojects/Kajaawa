import { requirePermissionApi } from "@/features/auth/server/guards";
import { MAX_PHOTO_BYTES } from "@/features/media/media-admin.schema";
import { replaceMedia } from "@/features/media/server/media.service";
import { ApiError } from "@/server/utils/api-error";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** The photo plus the form's own wrapping. */
const MAX_BODY_BYTES = MAX_PHOTO_BYTES + 64 * 1024;

/**
 * POST multipart form with the new picture (WebP) in `file`: puts it at this photo's address,
 * which stays the same (21 Dec 2026). Needs gallery:edit (or edit_own, for their own).
 */
export const POST = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "gallery:edit_own");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    throw new ApiError(413, "BAD_REQUEST", `Over ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Make the photo smaller and try again.`);
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw ApiError.badRequest("Send the new photo as the form field \"file\".");
  return apiSuccess(await replaceMedia(user, (await params).id, file), "Photo replaced. Its address stays the same.");
});
