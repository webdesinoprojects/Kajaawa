import { requirePermissionApi } from "@/features/auth/server/guards";
import { saveCityDates } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** PUT { city, from, to, counts, existing? }: cabs on a date or range. Replies `ask` (nothing saved) when some dates already have another number. Needs cab_inventory:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiSuccess(await saveCityDates(user, await readJsonBody(request, 16 * 1024)), "Saved.");
});
