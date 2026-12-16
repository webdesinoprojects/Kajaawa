import { requirePermissionApi } from "@/features/auth/server/guards";
import { getBlogCategoriesAdmin, saveBlogCategories } from "@/features/settings/server/settings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the blog categories, with the `version` to send back on save. Needs blog:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "blog:view");
  return apiSuccess(await getBlogCategoriesAdmin(user));
});

/** PUT { content, version }: saves the whole list. 409 if someone saved in between. Needs blog:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "blog:edit");
  return apiSuccess(await saveBlogCategories(user, await readJsonBody(request, 64 * 1024)), "Saved.");
});
