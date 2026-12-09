import { createBooking } from "@/features/bookings/server/bookings.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { submissionId, trip, vehicle, payMode, customer } books a cab;
 * { kind: "taxi_package", submissionId, package, vehicle, payMode, pickup, adults, children, customer }
 * books a taxi package. Either holds its cab until
 * payment (see bookings.schema.ts). 201 with { ref, total, payNow, balance, holdUntil };
 * 200 with the same booking when this submission was already saved. 409 when the cab is
 * sold out or the phone has too many unpaid bookings.
 */
export const POST = withErrorHandler(async (request: Request) => {
  const booking = await createBooking(await readJsonBody(request, 16 * 1024), getClientIp(request));
  return booking.repeat ? apiSuccess(booking, "Booking already saved.") : apiCreated(booking, "Booking saved. It is held while you pay.");
});
