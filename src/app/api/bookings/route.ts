import { getCustomer } from "@/features/account/server/account.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { createBooking } from "@/features/bookings/server/bookings.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { submissionId, trip, vehicle, payMode, customer } books a cab;
 * { kind: "taxi_package" | "experience" | "tour", … } books the other kinds (see
 * bookings.schema.ts). No email code needed (client decision, 18 Dec 2026): a guest books
 * with the email typed; logged in, the booking's email is always the login email. 201 with { ref, total,
 * payNow, balance, holdUntil, payment }; 200 with the same booking when this submission was
 * already saved. 409 when the cab is sold out or the phone, email or connection has too many unpaid bookings.
 */
export const POST = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  const customer = await getCustomer();
  const booking = await createBooking(await readJsonBody(request, 16 * 1024), getClientIp(request), customer && { id: customer.id, email: customer.email });
  return booking.repeat ? apiSuccess(booking, "Booking already saved.") : apiCreated(booking, "Booking saved. It is held while you pay.");
});
