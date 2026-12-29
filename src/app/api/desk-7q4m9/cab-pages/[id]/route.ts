import { requirePermissionApi } from "@/features/auth/server/guards";
import { getCabPageAdmin, saveCabPage } from "@/features/cabs/server/cab-pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one cab page (drafts too), with the `version` to send back on save. Needs cab_pages:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_pages:view");
  return apiSuccess(await getCabPageAdmin(user, (await params).id));
});

/** PUT { page, version }: saves the whole page. 409 if someone saved in between. Needs cab_pages:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_pages:edit_own");
  const saved = await saveCabPage(user, (await params).id, await readJsonBody(request, 1024 * 1024));
  return apiSuccess(saved, "Saved.");
});
