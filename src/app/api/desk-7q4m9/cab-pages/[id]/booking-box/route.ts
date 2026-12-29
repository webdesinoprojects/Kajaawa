import { requirePermissionApi } from "@/features/auth/server/guards";
import { getBookingBox, saveBookingBox } from "@/features/cab-booking/server/booking-box-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: how this cab page opens the booking box, with the page's `version`. Needs cab_pages:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_pages:view");
  return apiSuccess(await getBookingBox(user, (await params).id));
});

/** PUT { bookingBox: { tab, dir?, from?, to?, city? } | null, version }. Needs cab_pages:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_pages:edit_own");
  return apiSuccess(await saveBookingBox(user, (await params).id, await readJsonBody(request)), "Saved.");
});
