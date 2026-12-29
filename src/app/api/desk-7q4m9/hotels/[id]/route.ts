import { requirePermissionApi } from "@/features/auth/server/guards";
import { getHotelAdmin, saveHotel } from "@/features/hotels/server/hotels.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one hotel (drafts too), with the `version` to send back on save. Needs tours:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:view");
  return apiSuccess(await getHotelAdmin(user, (await params).id));
});

/** PUT { hotel, version }: saves the whole hotel. 409 if someone saved in between. Needs tours:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "tours:edit_own");
  const saved = await saveHotel(user, (await params).id, await readJsonBody(request, 256 * 1024));
  return apiSuccess(saved, "Saved.");
});
