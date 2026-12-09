import { requirePermissionApi } from "@/features/auth/server/guards";
import { cabPageBacklinks } from "@/features/pages/server/pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: the pages (and whether the home page) that link to this cab page; shown before unpublishing. Needs cab_pages:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "cab_pages:view");
  return apiSuccess(await cabPageBacklinks(user, (await params).id));
});
