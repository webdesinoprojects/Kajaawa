import { requirePermissionApi } from "@/features/auth/server/guards";
import { TOUR_STATUS_LIST } from "@/features/tours/tours-admin.schema";
import { createTour, listToursAdmin } from "@/features/tours/server/tours.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N: one page of tours, in /tours/ order. Needs tours:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "tours:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listToursAdmin(user, parseListQuery(params, TOUR_STATUS_LIST, "all")));
});

/** POST { tour, sortOrder? }: adds a new tour as a draft. Needs tours:edit. */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "tours:edit");
  // The largest tour today is about 33 KB; 1 MB leaves plenty of room.
  return apiCreated(await createTour(user, await readJsonBody(request, 1024 * 1024)), "Tour added as a draft.");
});
