import { requirePermissionApi } from "@/features/auth/server/guards";
import { deletePost, getPostAdmin, savePost } from "@/features/blog/server/blog-admin.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one post (drafts too), with the `version` to send back on save. Needs blog:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "blog:view");
  return apiSuccess(await getPostAdmin(user, (await params).id));
});

/** PUT { post, version }: saves the whole post. 409 if someone saved in between. Needs blog:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "blog:edit_own");
  return apiSuccess(await savePost(user, (await params).id, await readJsonBody(request, 1024 * 1024)), "Saved.");
});

/** DELETE: removes a draft for good. 409 while it is published. Needs blog:edit (or edit_own, for their own). */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "blog:edit_own");
  await deletePost(user, (await params).id);
  return apiSuccess(undefined, "Post deleted.");
});
