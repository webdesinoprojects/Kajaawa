import { requirePermissionApi } from "@/features/auth/server/guards";
import { deleteRedirect, getRedirectAdmin, saveRedirect } from "@/features/redirects/server/redirects.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one redirect, with the `version` to send back on save. Needs redirects:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "redirects:view");
  return apiSuccess(await getRedirectAdmin(user, (await params).id));
});

/** PUT { redirect, version }: changes it. 409 if someone saved in between. Needs redirects:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "redirects:edit_own");
  return apiSuccess(await saveRedirect(user, (await params).id, await readJsonBody(request)), "Saved.");
});

/** DELETE: removes it. Needs redirects:edit (or edit_own, for their own). */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "redirects:edit_own");
  await deleteRedirect(user, (await params).id);
  return apiSuccess(undefined, "Redirect removed.");
});
