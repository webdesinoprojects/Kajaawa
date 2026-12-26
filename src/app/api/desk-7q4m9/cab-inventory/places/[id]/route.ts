import { requirePermissionApi } from "@/features/auth/server/guards";
import { removePlace, savePlace } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH { name, airport }: a new name goes into every fare, package and page that has the old one. Needs cab_inventory:edit. */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiSuccess(await savePlace(user, (await params).id, await readJsonBody(request, 4 * 1024)), "Saved.");
});

/** DELETE: refused while a fare, package or page has it. Needs cab_inventory:edit. */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  await removePlace(user, (await params).id);
  return apiSuccess(undefined, "Removed.");
});
