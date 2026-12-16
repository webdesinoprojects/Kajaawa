import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { requirePermission } from "@/features/auth/server/guards";
import { ReviewForm } from "@/features/reviews/components/review-form";
import { reviewFormOptions } from "@/features/reviews/server/reviews.service";
import { businessToday } from "@/ui/business-date";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add review" };

/** <ADMIN_BASE>/reviews/new/: add a review. Needs reviews:edit. */
export default function NewReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewReview searchParams={searchParams} />
    </Suspense>
  );
}

/** ?tour=<slug> or ?experience=<slug> (from "Add a review" in that editor) picks it already, if it exists. */
async function NewReview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("reviews:edit");
  const options = await reviewFormOptions(user);
  const params = await searchParams;
  const tour = typeof params.tour === "string" && options.tours.some((t) => t.value === params.tour) ? params.tour : null;
  const experience = typeof params.experience === "string" && options.experiences.some((e) => e.value === params.experience) ? params.experience : null;
  const start = tour ? { subject: "tour" as const, subjectSlug: tour } : experience ? { subject: "experience" as const, subjectSlug: experience } : undefined;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={ADMIN_PATHS.reviews} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Reviews
      </Link>
      <h1 className="mt-3 mb-6 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add review</h1>
      <div className={`${card} p-5 sm:p-7`}>
        <ReviewForm initial={null} canEdit options={options} today={businessToday()} start={start} />
      </div>
    </div>
  );
}
