import { requireRoleApi } from "@/features/auth/server/guards";
import { assignLabel } from "@/features/settings/server/label-items.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * POST { label, add: [{ kind, slug }], remove: [{ kind, slug }] }: gives the label to the
 * tours / experiences in `add` and takes it off those in `remove`. Replies with the items
 * that changed. Admins only.
 */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requireRoleApi(request, "admin");
  return apiSuccess(await assignLabel(user, await readJsonBody(request, 128 * 1024)), "Saved.");
});
