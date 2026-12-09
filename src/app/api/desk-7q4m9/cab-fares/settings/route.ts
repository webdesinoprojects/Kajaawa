import { requirePermissionApi } from "@/features/auth/server/guards";
import { getFareRecord, saveFareRecord } from "@/features/cab-booking/server/cab-fares-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the booking settings (rules and package locations), with its `version`. Needs cab_fares:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_fares:view");
  return apiSuccess(await getFareRecord(user, "settings"));
});

/** PUT { content, version }: saves the booking settings (rules and package locations). 409 if someone saved in between. Needs cab_fares:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_fares:edit");
  return apiSuccess(await saveFareRecord(user, "settings", await readJsonBody(request, 128 * 1024)), "Saved.");
});
