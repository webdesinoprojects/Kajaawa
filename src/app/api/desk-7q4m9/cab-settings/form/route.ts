import { requirePermissionApi } from "@/features/auth/server/guards";
import { getCabFormAdmin, saveCabForm } from "@/features/cabs/server/cab-pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the cab booking form's options, with the `version` to send back on save. Needs cab_pages:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_pages:view");
  return apiSuccess(await getCabFormAdmin(user));
});

/** PUT { content, version }: saves the options; the cab enquiry check uses them at once. Needs cab_pages:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_pages:edit");
  return apiSuccess(await saveCabForm(user, await readJsonBody(request, 256 * 1024)), "Saved.");
});
