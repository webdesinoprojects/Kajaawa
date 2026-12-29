import { requirePermissionApi } from "@/features/auth/server/guards";
import { HOTEL_STATUS_LIST } from "@/features/hotels/hotels-admin.schema";
import { createHotel, listHotelsAdmin } from "@/features/hotels/server/hotels.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N: one page of hotels. Needs tours:view (hotels share it). */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "tours:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listHotelsAdmin(user, parseListQuery(params, HOTEL_STATUS_LIST, "all")));
});

/** POST { hotel }: adds a new hotel as a draft. Needs tours:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "tours:edit_own");
  return apiCreated(await createHotel(user, await readJsonBody(request, 256 * 1024)), "Hotel added as a draft.");
});
