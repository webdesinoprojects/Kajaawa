import { getCustomer } from "@/features/account/server/account.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { createBooking } from "@/features/bookings/server/bookings.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { ApiError } from "@/server/utils/api-error";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { submissionId, trip, vehicle, payMode, customer } books a cab;
 * { kind: "taxi_package" | "experience" | "tour", … } books the other kinds (see
 * bookings.schema.ts). Needs a logged-in customer (CUSTOMER_ACCOUNTS.md, Phase 4): 401
 * otherwise, and the booking's email is always the login email. 201 with { ref, total,
 * payNow, balance, holdUntil, payment }; 200 with the same booking when this submission was
 * already saved. 409 when the cab is sold out or the phone has too many unpaid bookings.
 */
export const POST = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  const customer = await getCustomer();
  if (!customer) throw ApiError.unauthorized("Please verify your email with a code to book.");
  const booking = await createBooking(await readJsonBody(request, 16 * 1024), getClientIp(request), { id: customer.id, email: customer.email });
  return booking.repeat ? apiSuccess(booking, "Booking already saved.") : apiCreated(booking, "Booking saved. It is held while you pay.");
});
