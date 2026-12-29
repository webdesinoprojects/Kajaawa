import { requirePermissionApi } from "@/features/auth/server/guards";
import { isTourType, TOUR_STATUS_LIST } from "@/features/tours/tours-admin.schema";
import { parseTourFilters } from "@/features/tours/tour-list-filters";
import { createTour, listToursAdmin } from "@/features/tours/server/tours.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N, and the list screen's type, filters and sort: one page of tours. Needs tours:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "tours:view");
  const params: Record<string, string> = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listToursAdmin(user, { query: parseListQuery(params, TOUR_STATUS_LIST, "all"), type: params.type === "both" || isTourType(params.type) ? params.type : null, ...parseTourFilters(params) }));
});

/** POST { tour, sortOrder? }: adds a new tour as a draft. Needs tours:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "tours:edit_own");
  // The largest tour today is about 33 KB; 1 MB leaves plenty of room.
  return apiCreated(await createTour(user, await readJsonBody(request, 1024 * 1024)), "Tour added as a draft.");
});
