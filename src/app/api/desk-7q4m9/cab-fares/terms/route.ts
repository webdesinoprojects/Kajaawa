import { requirePermissionApi } from "@/features/auth/server/guards";
import { getFareRecord, saveFareRecord } from "@/features/cab-booking/server/cab-fares-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET: the booking terms shown on the Review screen, with its `version`. Needs cab_fares:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_fares:view");
  return apiSuccess(await getFareRecord(user, "terms"));
});

/** PUT { content, version }: saves the booking terms shown on the Review screen. 409 if someone saved in between. Needs cab_fares:edit. */
export const PUT = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_fares:edit");
  return apiSuccess(await saveFareRecord(user, "terms", await readJsonBody(request, 128 * 1024)), "Saved.");
});
