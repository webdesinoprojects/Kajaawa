import { requirePermissionApi } from "@/features/auth/server/guards";
import { REVIEW_STATUS_LIST } from "@/features/reviews/reviews-admin.schema";
import { createReview, listReviewsAdmin } from "@/features/reviews/server/reviews.service";
import { apiCreated, apiSuccess } from "@/server/utils/api-response";
import { parseListQuery } from "@/server/utils/list-query";
import { readJsonBody } from "@/server/utils/request";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** GET ?status=published|hidden|all&q=…&page=N: one page of reviews, newest first. Needs reviews:view. */
export const GET = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "reviews:view");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return apiSuccess(await listReviewsAdmin(user, parseListQuery(params, REVIEW_STATUS_LIST, "all")));
});

/** POST { review }: adds a review. Needs reviews:edit (or edit_own, for their own). */
export const POST = withErrorHandler(async (request: Request) => {
  const user = await requirePermissionApi(request, "reviews:edit_own");
  return apiCreated(await createReview(user, await readJsonBody(request)), "Review added.");
});
