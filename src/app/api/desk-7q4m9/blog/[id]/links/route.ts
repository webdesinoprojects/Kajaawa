import { requirePermissionApi } from "@/features/auth/server/guards";
import { blogPostBacklinks } from "@/features/pages/server/pages.service";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: the pages and posts that link to this post; shown before unpublishing. Needs blog:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "blog:view");
  return apiSuccess(await blogPostBacklinks(user, (await params).id));
});
