import { requirePermissionApi } from "@/features/auth/server/guards";
import { REDIRECT_KIND_LIST } from "@/features/redirects/redirects-admin.schema";
import { createRedirect, listRedirectsAdmin } from "@/features/redirects/server/redirects.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=301|302|all&q=…&page=N: one page of redirects, A–Z by old address. Needs redirects:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "redirects:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listRedirectsAdmin(user, parseListQuery(params, REDIRECT_KIND_LIST, "all")));
});

/** POST { redirect: { from, to, status } }: adds a redirect (works within ~15 seconds). Needs redirects:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "redirects:edit_own");
  return apiCreated(await createRedirect(user, await readJsonBody(request)), "Redirect added.");
});
