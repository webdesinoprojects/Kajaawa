import { requireUserApi } from "@/features/auth/server/guards";
import { FILM_TOO_BIG, MAX_FILM_BYTES } from "@/features/media/media-admin.schema";
import { uploadFilm } from "@/features/media/server/film.service";
import { ApiError } from "@/server/utils/api-error";
import { apiCreated } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** The film plus the form's own wrapping. */
const MAX_BODY_BYTES = MAX_FILM_BYTES + 64 * 1024;

/** POST multipart form with one film in `file`: saves it and answers its address. Any staff member, like photos. */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requireUserApi(request);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw new ApiError(413, "BAD_REQUEST", FILM_TOO_BIG);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw ApiError.badRequest("Send one film as the form field \"file\".");
  return apiCreated(await uploadFilm(user, file), "Film uploaded.");
});
