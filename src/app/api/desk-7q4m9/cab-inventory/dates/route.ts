import { requirePermissionApi } from "@/features/auth/server/guards";
import { saveCityDates } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** PUT { city, vehicle, from, to, count | null }: one cab's number on a date or range (null = back to normal). Needs cab_inventory:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiSuccess(await saveCityDates(user, await readJsonBody(request, 4 * 1024)), "Saved.");
});
