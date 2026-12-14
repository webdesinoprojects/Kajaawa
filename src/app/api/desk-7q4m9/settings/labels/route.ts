import { requireRoleApi } from "@/features/auth/server/guards";
import { getLabelsAdmin, saveLabels } from "@/features/settings/server/settings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the labels, with the `version` to send back on save. Admins only. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requireRoleApi(request, "admin");
  return apiSuccess(await getLabelsAdmin(user));
});

/** PUT { content, version }: saves the whole list. 409 if someone saved in between. Admins only. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requireRoleApi(request, "admin");
  return apiSuccess(await saveLabels(user, await readJsonBody(request, 64 * 1024)), "Saved.");
});
