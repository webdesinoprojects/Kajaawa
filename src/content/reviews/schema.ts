/**
 * Reviews (decided 15 Dec 2026): each written once in Admin → Reviews and shown on every
 * page it belongs to. A review is about one tour, one experience, one cab page, one taxi
 * package (17 Dec 2026), or Kajaawa in general;
 * a general one ticks the destinations whose pages show it. Stored in the `reviews`
 * table. Safe for the browser (the admin form checks with it too).
 *
 * The star number on cards and in Google stays each tour's typed rating; reviews are the
 * written words under it, so adding one never changes that number.
 */
import { z } from "zod";

export const REVIEW_STATUSES = ["published", "hidden"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_SUBJECTS = ["tour", "experience", "cab", "taxi", "general"] as const;
export type ReviewSubject = (typeof REVIEW_SUBJECTS)[number];

/** What a review can be about, in words ("Pick the cab page."). */
export const SUBJECT_NOUN = { tour: "tour", experience: "experience", cab: "cab page", taxi: "taxi package" } as const;

const SLUG = /^[a-z0-9-]+$/;
const isoDate = z.iso.date("Pick a date.");

export const reviewSchema = z
  .object({
    status: z.enum(REVIEW_STATUSES),
    subject: z.enum(REVIEW_SUBJECTS),
    /** The tour's, experience's, cab page's or taxi package's address; null for a general review. */
    subjectSlug: z.string().regex(SLUG).max(120).nullable(),
    /** General reviews: the destinations (by address) whose pages show it. */
    destinations: z.array(z.string().regex(SLUG).max(120)).max(50),
    name: z.string().trim().min(1, "Type the reviewer's name.").max(100, "At most 100 characters."),
    place: z.string().trim().max(100, "At most 100 characters."),
    /** When it was written (or the trip); null when not known (the old site's reviews had no dates). */
    date: isoDate.nullable(),
    rating: z.number().int().min(1, "Pick 1 to 5 stars.").max(5, "Pick 1 to 5 stars."),
    text: z.string().trim().min(1, "Type the review.").max(5000, "At most 5,000 characters."),
    packageName: z.string().trim().max(120, "At most 120 characters."),
    reply: z.string().trim().max(3000, "At most 3,000 characters."),
    replyDate: isoDate.nullable(),
  })
  .superRefine((r, ctx) => {
    if (r.subject === "general") {
      if (r.subjectSlug !== null) ctx.addIssue({ code: "custom", path: ["subjectSlug"], message: "A general review isn't about one page." });
    } else {
      if (!r.subjectSlug) ctx.addIssue({ code: "custom", path: ["subjectSlug"], message: `Pick the ${SUBJECT_NOUN[r.subject]}.` });
      if (r.destinations.length) ctx.addIssue({ code: "custom", path: ["destinations"], message: `Only general reviews tick destinations: this one follows its ${SUBJECT_NOUN[r.subject]}'s.` });
    }
    if (r.reply && !r.replyDate) ctx.addIssue({ code: "custom", path: ["replyDate"], message: "Pick the reply's date." });
  });
export type Review = z.infer<typeof reviewSchema>;

/** A new review's starting values. */
export const blankReview = (today: string): Review => ({
  status: "published",
  subject: "tour",
  subjectSlug: null,
  destinations: [],
  name: "",
  place: "",
  date: today,
  rating: 5,
  text: "",
  packageName: "",
  reply: "",
  replyDate: null,
});
