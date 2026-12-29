import { requirePermissionApi } from "@/features/auth/server/guards";
import { getTaxiPackage, removeTaxiPackage, saveTaxiPackage } from "@/features/cab-booking/server/taxi-packages-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one taxi package, with its `version`. Needs cab_fares:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:view");
  return apiSuccess(await getTaxiPackage(user, (await params).id));
});

/** PUT { package, version }: saves the whole package. 409 if someone saved in between. Needs cab_fares:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:edit_own");
  return apiSuccess(await saveTaxiPackage(user, (await params).id, await readJsonBody(request, 256 * 1024)), "Saved.");
});

/** DELETE: removes a draft. Needs cab_fares:edit (or edit_own, for their own). */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:edit_own");
  await removeTaxiPackage(user, (await params).id);
  return apiSuccess(undefined, "Taxi package deleted.");
});
