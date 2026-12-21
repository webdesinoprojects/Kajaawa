import { requirePermissionApi } from "@/features/auth/server/guards";
import { getCityStock, saveCityNormal } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?city=<id>&from=YYYY-MM-DD: one stock city's 14 days. Needs cab_inventory:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:view");
  const url = new URL(request.url);
  return apiSuccess(await getCityStock(user, { city: url.searchParams.get("city") ?? undefined, from: url.searchParams.get("from") ?? undefined }));
});

/** PUT { city, normal, before }: saves a city's normal numbers. 409 if someone changed them meanwhile. Needs cab_inventory:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiSuccess(await saveCityNormal(user, await readJsonBody(request, 16 * 1024)), "Saved.");
});
