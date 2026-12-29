import { requirePermissionApi } from "@/features/auth/server/guards";
import { PAGE_STATUS_LIST, pageKindOf } from "@/features/pages/pages-admin.schema";
import { createPage, listPagesAdmin } from "@/features/pages/server/pages.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?kind=<category>&status=published|draft|all&q=…&page=N: one page of pages, in category order. Needs pages:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "pages:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listPagesAdmin(user, parseListQuery(params, PAGE_STATUS_LIST, "all"), pageKindOf(params.kind)));
});

/** POST { page }: adds a new page as a draft. Needs pages:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "pages:edit_own");
  // The largest page today is about 120 KB; 1 MB leaves plenty of room.
  return apiCreated(await createPage(user, await readJsonBody(request, 1024 * 1024)), "Page added as a draft.");
});
