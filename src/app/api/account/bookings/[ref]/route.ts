import { getCustomer } from "@/features/account/server/account.service";
import { getCustomerBooking } from "@/features/account/server/account-bookings.service";
import { apiSuccess } from "@/server/utils/api-response";
import { ApiError } from "@/server/utils/api-error";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ ref: string }> };

/** GET: one of the logged-in customer's bookings in full. 401 logged out; 404 not theirs or unknown. */
export const GET = withErrorHandler(async (_request: Request, { params }: Ctx) => {
  const customer = await getCustomer();
  if (!customer) throw ApiError.unauthorized("Please log in to see your booking.");
  return apiSuccess({ booking: await getCustomerBooking(customer, (await params).ref) });
});
