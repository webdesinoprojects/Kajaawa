import { requirePermissionApi } from "@/features/auth/server/guards";
import { createFare, fareKind, listFares } from "@/features/cab-booking/server/cab-fares-admin.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** [kind]: vehicles, routes, transfers or hourly. */
type Ctx = { params: Promise<{ kind: string }> };

/** GET: the whole list, each with the `version` to send back on save. Needs cab_fares:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:view");
  return apiSuccess(await listFares(user, fareKind((await params).kind)));
});

/** POST { item }: adds one. Needs cab_fares:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:edit_own");
  const kind = fareKind((await params).kind);
  return apiCreated(await createFare(user, kind, await readJsonBody(request, 64 * 1024)), "Added.");
});
