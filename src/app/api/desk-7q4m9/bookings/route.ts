import { requirePermissionApi } from "@/features/auth/server/guards";
import { BOOKING_TABS } from "@/features/bookings/bookings-admin.types";
import { listBookings } from "@/features/bookings/server/bookings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET ?status=upcoming|attention|waiting|completed|expired|cancelled|all&q=…&page=N: one page
 * of bookings, with each tab's count. Opens on "upcoming". Needs cab_enquiries:view.
 */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_enquiries:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listBookings(user, parseListQuery(params, BOOKING_TABS, "upcoming")));
});
