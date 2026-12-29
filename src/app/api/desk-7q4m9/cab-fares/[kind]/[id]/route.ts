import { requirePermissionApi } from "@/features/auth/server/guards";
import { fareKind, getFare, removeFare, saveFare } from "@/features/cab-booking/server/cab-fares-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ kind: string; id: string }> };

/** GET: one record, with its `version`. Needs cab_fares:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:view");
  const { kind, id } = await params;
  return apiSuccess(await getFare(user, fareKind(kind), id));
});

/** PUT { item, version }: saves the whole record. 409 if someone saved in between. Needs cab_fares:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:edit_own");
  const { kind, id } = await params;
  return apiSuccess(await saveFare(user, fareKind(kind), id, await readJsonBody(request, 64 * 1024)), "Saved.");
});

/** DELETE: removes it (a cab type still in use is refused). Needs cab_fares:edit (or edit_own, for their own). */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_fares:edit_own");
  const { kind, id } = await params;
  await removeFare(user, fareKind(kind), id);
  return apiSuccess(undefined, "Removed.");
});
