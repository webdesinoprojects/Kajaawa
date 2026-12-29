import { requirePermissionApi } from "@/features/auth/server/guards";
import { getTourAdmin, saveTour } from "@/features/tours/server/tours.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one tour (drafts too), with the `version` to send back on save. Needs tours:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:view");
  return apiSuccess(await getTourAdmin(user, (await params).id));
});

/** PUT { tour, version, sortOrder? }: saves the whole tour. 409 if someone saved in between. Needs tours:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:edit_own");
  const saved = await saveTour(user, (await params).id, await readJsonBody(request, 1024 * 1024));
  return apiSuccess(saved, "Saved.");
});
