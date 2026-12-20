import { requirePermissionApi } from "@/features/auth/server/guards";
import { saveStockBulk } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * PUT { pools, vehicle, count, before }: sets one cab's count on every listed trip that has a price
 * for it (bulk edit). All or nothing; 409 if any changed meanwhile. Needs cab_inventory:edit.
 */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiSuccess(await saveStockBulk(user, await readJsonBody(request, 64 * 1024)), "Saved.");
});
