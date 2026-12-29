import { requirePermissionApi } from "@/features/auth/server/guards";
import { deleteReview, getReviewAdmin, saveReview } from "@/features/reviews/server/reviews.service";
import { apiSuccess } from "@/server/utils/api-response";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

type Ctx = { params: Promise<{ id: string }> };

/** GET: one review, with the `version` to send back on save. Needs reviews:view. */
export const GET = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "reviews:view");
  return apiSuccess(await getReviewAdmin(user, (await params).id));
});

/** PUT { review, version }: changes it. 409 if someone saved in between. Needs reviews:edit (or edit_own, for their own). */
export const PUT = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "reviews:edit_own");
  return apiSuccess(await saveReview(user, (await params).id, await readJsonBody(request)), "Saved.");
});

/** DELETE: deletes it for good. Needs reviews:edit (or edit_own, for their own). */
export const DELETE = withErrorHandler(async (request: Request, { params }: Ctx) => {
  const user = await requirePermissionApi(request, "reviews:edit_own");
  await deleteReview(user, (await params).id);
  return apiSuccess(undefined, "Review deleted.");
});
