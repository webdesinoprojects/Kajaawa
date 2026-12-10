import { getCustomer } from "@/features/account/server/account.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { resumeBookingPayment } from "@/features/bookings/server/bookings.service";
import { apiSuccess } from "@/server/utils/api-response";
import { ApiError } from "@/server/utils/api-error";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ ref: string }> };

/**
 * POST: "Pay now" for the customer's own booking still held for payment. Same reply as
 * `POST /api/bookings/` (with `payment` to open Cashfree, or `payment: null` once it can't be
 * paid any more). 401 logged out; 404 not theirs or unknown.
 */
export const POST = withErrorHandler(async (request: Request, { params }: Ctx) => {
  assertSameOrigin(request);
  const customer = await getCustomer();
  if (!customer) throw ApiError.unauthorized("Please verify your email with a code to pay.");
  return apiSuccess(await resumeBookingPayment((await params).ref, customer.id));
});
