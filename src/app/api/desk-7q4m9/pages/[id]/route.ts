import { requirePermissionApi } from "@/features/auth/server/guards";
import { getPageAdmin, savePage } from "@/features/pages/server/pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one page (drafts too), with the `version` to send back on save. Needs pages:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "pages:view");
  return apiSuccess(await getPageAdmin(user, (await params).id));
});

/** PUT { page, version }: saves the whole page (not its address). 409 if someone saved in between. Needs pages:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "pages:edit_own");
  const saved = await savePage(user, (await params).id, await readJsonBody(request, 1024 * 1024));
  return apiSuccess(saved, "Saved.");
});
