/**
 * In the tour, experience, cab page and taxi package editors (the last two since 17 Dec 2026; the first two where the reviews list used to be): how many reviews
 * this one has and where they are kept (Admin → Reviews, 15 Dec 2026). Safe for the browser.
 */
import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { SUBJECT_NOUN } from "@/content/reviews/schema";
import { secondaryButton } from "@/features/admin-shell/components/ui";
import { ArrowUpRightIcon, PlusIcon } from "@/ui/icons";

export type ReviewsNoteInfo = {
  /** Shown and hidden reviews about it; null while it is being added (no address yet). */
  counts: { shown: number; hidden: number } | null;
  /** The user may open Admin → Reviews. */
  canOpen: boolean;
};

export function ReviewsNote({ subject, slug, info }: { subject: keyof typeof SUBJECT_NOUN; slug: string; info: ReviewsNoteInfo }) {
  const { counts, canOpen } = info;
  const noun = (n: number) => `${n} ${n === 1 ? "review" : "reviews"}`;
  return (
    <div className="flex flex-col gap-4 sm:col-span-2">
      <p className="text-[0.95rem]">
        {counts === null
          ? `Save the ${SUBJECT_NOUN[subject]} first; then add its reviews in Admin → Reviews.`
          : counts.shown + counts.hidden === 0
            ? `No reviews yet. Add them in Admin → Reviews.`
            : `${noun(counts.shown)} shown on this page${counts.hidden ? `, ${counts.hidden} hidden` : ""}. They are kept in Admin → Reviews.`}
      </p>
      {counts !== null && canOpen ? (
        <div className="flex flex-wrap gap-3">
          {counts.shown + counts.hidden > 0 ? (
            <Link href={`${ADMIN_PATHS.reviews}?q=${encodeURIComponent(slug)}`} className={secondaryButton}>
              See its reviews <ArrowUpRightIcon />
            </Link>
          ) : null}
          <Link href={`${ADMIN_PATHS.reviews}new/?${subject}=${encodeURIComponent(slug)}`} className={secondaryButton}>
            <PlusIcon /> Add a review
          </Link>
        </div>
      ) : counts !== null ? (
        <p className="text-[0.85rem] text-moss">Ask an admin for access to Reviews to add or change them.</p>
      ) : null}
    </div>
  );
}
