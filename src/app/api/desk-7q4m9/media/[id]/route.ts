import { requirePermissionApi, requireUserApi } from "@/features/auth/server/guards";
import { deleteMedia, getMedia, updateMedia } from "@/features/media/server/media.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one photo and where it is used. Any staff member. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  await requireUserApi(request);
  return apiSuccess(await getMedia((await params).id));
});

/** PATCH { fileName, alt, version }. 409 if someone changed it in between. Needs gallery:edit. */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "gallery:edit");
  return apiSuccess(await updateMedia(user, (await params).id, await readJsonBody(request)), "Saved.");
});

/** DELETE: removes it for good, its files in the uploads folder too. 409 while it is used. Needs gallery:edit. */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "gallery:edit");
  await deleteMedia(user, (await params).id);
  return apiSuccess(undefined, "Photo deleted.");
});
