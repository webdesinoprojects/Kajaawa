import { requirePermissionApi } from "@/features/auth/server/guards";
import { actOnBooking } from "@/features/bookings/server/bookings-actions.service";
import { getBooking } from "@/features/bookings/server/bookings-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ ref: string }> };

/** GET: one booking with its trip, customer, money, payments and emails. Needs cab_enquiries:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_enquiries:view");
  return apiSuccess(await getBooking(user, (await params).ref));
});

/**
 * PATCH { action, … }: what the office can do. Needs cab_enquiries:edit.
 *   { action: "complete", version }                 confirmed → completed
 *   { action: "cancel", version, reason }           confirmed or waiting → cancelled (frees the cab)
 *   { action: "note", version, adminNote }          team note ("" removes it)
 *   { action: "handle-payment", cfPaymentId, note } a payment problem dealt with
 *   { action: "resend-email", type }                a failed email, sent again
 * 409 when someone changed the booking in between, or the action doesn't fit its status.
 */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_enquiries:edit");
  return apiSuccess(await actOnBooking(user, (await params).ref, await readJsonBody(request)), "Saved.");
});
