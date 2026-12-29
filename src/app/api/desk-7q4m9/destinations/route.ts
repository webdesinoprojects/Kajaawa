import { requirePermissionApi } from "@/features/auth/server/guards";
import { DESTINATION_STATUS_LIST } from "@/features/destinations/destinations-admin.schema";
import { createDestination, listDestinationsAdmin } from "@/features/destinations/server/destinations.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N: one page of destinations. Needs destinations:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "destinations:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listDestinationsAdmin(user, parseListQuery(params, DESTINATION_STATUS_LIST, "all")));
});

/** POST { destination }: adds a new destination as a draft. Needs destinations:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "destinations:edit_own");
  // A destination is larger than an experience (listings, attractions, travel info…).
  return apiCreated(await createDestination(user, await readJsonBody(request, 1024 * 1024)), "Destination added as a draft.");
});
