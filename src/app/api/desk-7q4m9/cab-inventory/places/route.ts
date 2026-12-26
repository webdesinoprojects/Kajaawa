import { requirePermissionApi } from "@/features/auth/server/guards";
import { addPlace } from "@/features/cab-booking/server/cab-inventory.service";
import { apiCreated } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** POST { city, name, airport }: adds a location to a city. Needs cab_inventory:edit. */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "cab_inventory:edit");
  return apiCreated(await addPlace(user, await readJsonBody(request, 4 * 1024)), "Added.");
});
