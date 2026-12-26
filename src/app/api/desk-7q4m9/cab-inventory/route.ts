import { requirePermissionApi } from "@/features/auth/server/guards";
import { getCityStock } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?city=<id>&from=YYYY-MM-DD: one stock city's 14 days. Needs cab_inventory:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:view");
  const url = new URL(request.url);
  return apiSuccess(await getCityStock(user, { city: url.searchParams.get("city") ?? undefined, from: url.searchParams.get("from") ?? undefined }));
});
