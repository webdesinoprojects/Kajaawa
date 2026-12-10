import { getCustomer, lastBookingContact, updateCustomerDetails } from "@/features/account/server/account.service";
import { assertSameOrigin } from "@/features/auth/server/guards";
import { ApiError } from "@/server/utils/api-error";
import { readJsonBody } from "@/server/utils/request";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET: the logged-in customer ({ customer: { email, name, phone, lastBooking } }) or
 * { customer: null }. `lastBooking` (name and phone of their newest booking) starts the
 * next booking form.
 * Read by the browser after a page loads, so the content pages themselves stay static.
 * Never cached (apiSuccess sends no-store).
 */
export const GET = withErrorHandler(async () => {
  const customer = await getCustomer();
  if (!customer) return apiSuccess({ customer: null });
  const lastBooking = await lastBookingContact(customer.id);
  return apiSuccess({ customer: { email: customer.email, name: customer.name, phone: customer.phone, lastBooking } });
});

/** PATCH { name, phone }: "My details". Either may be "". 401 logged out; 422 with field messages. */
export const PATCH = withErrorHandler(async (request: Request) => {
  assertSameOrigin(request);
  const customer = await getCustomer();
  if (!customer) throw ApiError.unauthorized("Please log in again.");
  const saved = await updateCustomerDetails(customer, await readJsonBody(request, 1024));
  return apiSuccess({ customer: saved }, "Your details are saved.");
});
