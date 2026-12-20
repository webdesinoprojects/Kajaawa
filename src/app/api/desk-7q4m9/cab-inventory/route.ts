import { requirePermissionApi } from "@/features/auth/server/guards";
import { listInventory, saveStock } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: every trip (route one way / round trip, airport direction, taxi package, hourly city) with its cab counts. Needs cab_inventory:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:view");
  return apiSuccess(await listInventory(user));
});

/** PUT { pool, counts, before }: saves one trip's cab counts. 409 if someone changed them meanwhile. Needs cab_inventory:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiSuccess(await saveStock(user, await readJsonBody(request, 16 * 1024)), "Saved.");
});
