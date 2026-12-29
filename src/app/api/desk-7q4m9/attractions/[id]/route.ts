import { requirePermissionApi } from "@/features/auth/server/guards";
import { getAttractionAdmin, saveAttraction } from "@/features/attractions/server/attractions.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one attraction (drafts too), with the `version` to send back on save. Needs destinations:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "destinations:view");
  return apiSuccess(await getAttractionAdmin(user, (await params).id));
});

/** PUT { attraction, version }: saves the whole attraction. 409 if someone saved in between. Needs destinations:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "destinations:edit_own");
  const saved = await saveAttraction(user, (await params).id, await readJsonBody(request, 256 * 1024));
  return apiSuccess(saved, "Saved.");
});
