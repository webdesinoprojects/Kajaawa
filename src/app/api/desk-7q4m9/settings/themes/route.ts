import { requireRoleApi } from "@/features/auth/server/guards";
import { getThemeListsAdmin, saveThemeLists } from "@/features/settings/server/settings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the three theme lists, with the `version` to send back on save. Admins only. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requireRoleApi(request, "admin");
  return apiSuccess(await getThemeListsAdmin(user));
});

/** PUT { content, version }: saves all three lists. 409 if someone saved in between. Admins only. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requireRoleApi(request, "admin");
  return apiSuccess(await saveThemeLists(user, await readJsonBody(request, 64 * 1024)), "Saved.");
});
