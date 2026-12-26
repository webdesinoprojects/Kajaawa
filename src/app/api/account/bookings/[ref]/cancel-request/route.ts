import { getCustomer } from "@/features/account/server/account.service";
import { getCustomerBooking } from "@/features/account/server/account-bookings.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { requestCancel } from "@/features/bookings/server/cancel-request.service";
import { apiSuccess } from "@/server/utils/api-response";
import { ApiError } from "@/server/utils/api-error";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ ref: string }> };

/**
 * POST { reason? }: the customer asks to cancel their own booking. Nothing is cancelled: the
 * office is emailed and decides. Replies with the booking as it is now. 401 logged out; 404 not
 * theirs or unknown; 409 when it can't be asked for.
 */
export const POST = withErrorHandler(async (request: Request, { params }: Ctx) => {
  assertSameOrigin(request);
  const customer = await getCustomer();
  if (!customer) throw ApiError.unauthorized("Please log in again to ask for a cancellation.");
  const booking = await getCustomerBooking(customer, (await params).ref);
  await requestCancel(booking, customer.id, await request.json().catch(() => null));
  return apiSuccess({ booking: await getCustomerBooking(customer, booking.ref) });
});
