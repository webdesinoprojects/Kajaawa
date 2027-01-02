import { requirePermissionApi } from "@/features/auth/server/guards";
import { getAttractionsPageAdmin, saveAttractionsPage } from "@/features/settings/server/settings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the settings, with the `version` to send back on save. Needs home:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "home:view");
  return apiSuccess(await getAttractionsPageAdmin(user));
});

/** PUT { content, version }: saves them. 409 if someone saved in between. Needs home:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "home:edit");
  return apiSuccess(await saveAttractionsPage(user, await readJsonBody(request, 256 * 1024)), "Saved.");
});
