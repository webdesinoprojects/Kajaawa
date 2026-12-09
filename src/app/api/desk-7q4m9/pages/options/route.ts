import { requirePermissionApi } from "@/features/auth/server/guards";
import { pageLinkOptions } from "@/features/pages/server/pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: what the editor's pickers offer (every tour, drafts marked, for the tour cards). Needs pages:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "pages:view");
  return apiSuccess(await pageLinkOptions(user));
});
