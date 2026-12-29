import { requirePermissionApi } from "@/features/auth/server/guards";
import { getDestinationAdmin, saveDestination } from "@/features/destinations/server/destinations.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one destination (drafts too), with the `version` to send back on save. Needs destinations:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "destinations:view");
  return apiSuccess(await getDestinationAdmin(user, (await params).id));
});

/** PUT { destination, version }: saves the whole destination. 409 if someone saved in between. Needs destinations:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "destinations:edit_own");
  const saved = await saveDestination(user, (await params).id, await readJsonBody(request, 1024 * 1024));
  return apiSuccess(saved, "Saved.");
});
