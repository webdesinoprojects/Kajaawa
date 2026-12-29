import { requirePermissionApi } from "@/features/auth/server/guards";
import { ATTRACTION_STATUS_LIST } from "@/features/attractions/attractions-admin.schema";
import { createAttraction, listAttractionsAdmin } from "@/features/attractions/server/attractions.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N: one page of attractions. Needs destinations:view (attractions share it). */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "destinations:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listAttractionsAdmin(user, parseListQuery(params, ATTRACTION_STATUS_LIST, "all")));
});

/** POST { attraction }: adds a new attraction as a draft. Needs destinations:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "destinations:edit_own");
  return apiCreated(await createAttraction(user, await readJsonBody(request, 256 * 1024)), "Attraction added as a draft.");
});
