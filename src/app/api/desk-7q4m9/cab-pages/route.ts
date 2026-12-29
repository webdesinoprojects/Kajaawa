import { requirePermissionApi } from "@/features/auth/server/guards";
import { CAB_PAGE_STATUS_LIST } from "@/features/cabs/cab-pages-admin.schema";
import { createCabPage, listCabPagesAdmin } from "@/features/cabs/server/cab-pages.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N: one page of cab pages, A–Z by title. Needs cab_pages:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_pages:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listCabPagesAdmin(user, parseListQuery(params, CAB_PAGE_STATUS_LIST, "all")));
});

/** POST { page }: adds a new cab page as a draft. Needs cab_pages:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_pages:edit_own");
  // The largest cab page today is about 40 KB; 1 MB leaves plenty of room.
  return apiCreated(await createCabPage(user, await readJsonBody(request, 1024 * 1024)), "Cab page added as a draft.");
});
