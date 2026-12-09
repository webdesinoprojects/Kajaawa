import { requirePermissionApi } from "@/features/auth/server/guards";
import { pageBacklinks } from "@/features/pages/server/pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: the pages (and whether the home page) that link to this page; shown before unpublishing. Needs pages:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "pages:view");
  return apiSuccess(await pageBacklinks(user, (await params).id));
});
