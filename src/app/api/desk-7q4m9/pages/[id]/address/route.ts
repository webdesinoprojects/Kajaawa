import { requirePermissionApi } from "@/features/auth/server/guards";
import { changePageAddress } from "@/features/pages/server/pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH { path, version }: moves the page; the old address gets a 301 redirect to the new one. Needs pages:edit (or edit_own, for their own). */
export const PATCH = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "pages:edit_own");
  const saved = await changePageAddress(user, (await params).id, await readJsonBody(request));
  return apiSuccess(saved, `Moved to ${saved.slug}. The old address now redirects there.`);
});
