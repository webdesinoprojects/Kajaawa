import { requirePermissionApi } from "@/features/auth/server/guards";
import { BLOG_STATUS_LIST } from "@/features/blog/blog-admin.schema";
import { createPost, listPostsAdmin } from "@/features/blog/server/blog-admin.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|draft|all&q=…&page=N: one page of posts, newest first. Needs blog:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "blog:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listPostsAdmin(user, parseListQuery(params, BLOG_STATUS_LIST, "all")));
});

/** POST { post }: adds a new post as a draft. Needs blog:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "blog:edit_own");
  return apiCreated(await createPost(user, await readJsonBody(request, 1024 * 1024)), "Post added as a draft.");
});
