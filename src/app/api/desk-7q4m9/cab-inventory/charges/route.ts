import { requirePermissionApi } from "@/features/auth/server/guards";
import { saveCityCharges } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** PUT { city, charges, before }: saves a city's extra charges. 409 if someone changed them meanwhile. Prices, so needs cab_fares:edit (and cab_inventory:view, the screen's own). */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_fares:edit");
  return apiSuccess(await saveCityCharges(user, await readJsonBody(request, 32 * 1024)), "Saved.");
});
