import { requirePermissionApi } from "@/features/auth/server/guards";
import { removeCity, renameCity } from "@/features/cab-booking/server/cab-inventory.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH { name }: renames the city; its cab numbers and bookings stay with it. Needs cab_inventory:edit. */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiSuccess(await renameCity(user, (await params).id, await readJsonBody(request, 4 * 1024)), "Saved.");
});

/** DELETE: removes it with its cab numbers (refused while a fare or booking uses it). Needs cab_inventory:edit. */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  await removeCity(user, (await params).id);
  return apiSuccess(undefined, "Removed.");
});
