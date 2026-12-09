import { requirePermissionApi } from "@/features/auth/server/guards";
import { cabPageLinkOptions } from "@/features/cabs/server/cab-pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: what the editor's pickers offer (every tour, drafts marked, for the tour rails). Needs cab_pages:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_pages:view");
  return apiSuccess(await cabPageLinkOptions(user));
});
