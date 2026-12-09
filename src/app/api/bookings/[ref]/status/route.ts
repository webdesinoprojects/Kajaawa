import { getBookingStatus } from "@/features/bookings/server/booking-status";
import { apiSuccess } from "@/server/utils/api-response";
import { getClientIp } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ ref: string }> };

/**
 * GET: a booking's status and trip, for the return page `/booking/<ref>/` (no personal
 * details). `?check=1` lets the server ask Cashfree once while it waits for payment.
 * 404 for an unknown or badly formed reference.
 */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const check = new URL(request.url).searchParams.get("check") === "1";
  return apiSuccess(await getBookingStatus((await params).ref, { check, clientKey: getClientIp(request) }));
});
