/**
 * What the admin sends when it adds or changes a review. Safe for the browser. The review
 * itself is checked by `reviewSchema` (src/content/reviews/schema.ts).
 */
import { z } from "zod";
import { REVIEW_STATUSES, type ReviewStatus } from "@/content/reviews/schema";

/** List tabs. */
export const REVIEW_STATUS_LIST = REVIEW_STATUSES;
export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = { published: "Shown", hidden: "Hidden" };

/** POST: a new review. */
export const createReviewSchema = z.object({ review: z.unknown() });

/** PUT: the whole review plus the version the editor started from. */
export const saveReviewSchema = z.object({
  review: z.unknown(),
  /** `version` from the last read. A save is refused if someone saved in between. */
  version: z.string().min(1, "Missing version. Reload the page and try again."),
});
