import { getCustomer } from "@/features/account/server/account.service";
import { listCustomerBookings } from "@/features/account/server/account-bookings.service";
import { apiSuccess } from "@/server/utils/api-response";
import { ApiError } from "@/server/utils/api-error";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET: the logged-in customer's bookings ({ bookings: AccountBookingCard[] }), upcoming
 * first. 401 when not logged in. Never cached (apiSuccess sends no-store).
 */
export const GET = withErrorHandler(async () => {
  const customer = await getCustomer();
  if (!customer) throw ApiError.unauthorized("Please log in to see your bookings.");
  return apiSuccess({ bookings: await listCustomerBookings(customer) });
});
