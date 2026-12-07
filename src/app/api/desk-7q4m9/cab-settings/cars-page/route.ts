import { requirePermissionApi } from "@/features/auth/server/guards";
import { getCabIndexAdmin, saveCabIndex } from "@/features/cabs/server/cab-pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the /cars/ page, with the `version` to send back on save. Needs cab_pages:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_pages:view");
  return apiSuccess(await getCabIndexAdmin(user));
});

/** PUT { content, version }: saves the /cars/ page. 409 if someone saved in between. Needs cab_pages:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_pages:edit");
  return apiSuccess(await saveCabIndex(user, await readJsonBody(request, 1024 * 1024)), "Saved.");
});
