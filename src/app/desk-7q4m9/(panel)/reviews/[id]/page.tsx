import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { ReviewForm } from "@/features/reviews/components/review-form";
import { getReviewAdmin, reviewFormOptions } from "@/features/reviews/server/reviews.service";
import { canChange } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { businessToday } from "@/ui/business-date";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit review" };

/** <ADMIN_BASE>/reviews/:id/: change, hide or delete a review. Needs reviews:view (edit to change). */
export default function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ReviewView params={params} />
    </Suspense>
  );
}

async function ReviewView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("reviews:view");
  const { id } = await params;
  const [record, options] = await Promise.all([
    getReviewAdmin(user, id).catch((error: unknown) => {
      if (error instanceof ApiError && error.statusCode === 404) notFound();
      throw error;
    }),
    reviewFormOptions(user),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={ADMIN_PATHS.reviews} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Reviews
      </Link>
      <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">Review by {record.name}</h1>
      <p className="mt-1 mb-6 text-[0.9rem] text-moss">
        {record.about} · Last saved {formatDateTime(record.updatedAt)}
        {record.updatedBy ? ` by ${record.updatedBy}` : " (imported)"}
      </p>
      <div className={`${card} p-5 sm:p-7`}>
        <ReviewForm key={record.id} initial={record} canEdit={canChange(user, "reviews", record.createdById)} options={options} today={businessToday()} />
      </div>
      <div className="mt-8">
        <HistoryPanel user={user} type="review" id={record.id} />
      </div>
    </div>
  );
}
