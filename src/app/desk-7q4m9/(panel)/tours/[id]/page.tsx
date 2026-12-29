import { ContentTypeTag } from "@/features/admin-shell/components/content-type-tag";
import { hotelChoices } from "@/features/hotels/server/hotels.service";
import { attractionChoices } from "@/features/attractions/server/day-attractions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { reviewsForSubjectAdmin } from "@/features/reviews/server/reviews.service";
import { businessToday } from "@/ui/business-date";
import { TourEditor } from "@/features/tours/components/editor/tour-editor";
import { getTourAdmin } from "@/features/tours/server/tours.service";
import { relatedChoices } from "@/features/experiences/server/related-choices";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { canChange, hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";

export const metadata: Metadata = { title: "Edit tour" };

/** <ADMIN_BASE>/tours/:id/: edit every part of a tour and its card; publish or unpublish. Needs tours:view (edit to change). */
export default function TourPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <TourView params={params} />
    </Suspense>
  );
}

async function TourView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("tours:view");
  const { id } = await params;
  const record = await getTourAdmin(user, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  // Its reviews in Admin → Reviews are still filed as a tour's or an experience's (until step 4).
  const reviewSubject = record.tour.type === "experience" ? "experience" : "tour";

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.tours} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Tours
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.tour.title || record.slug}</h1>
          <ContentTypeTag kind={record.tour.type} />
        </div>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      {/* The editor keeps its own state after a save (it gets the saved record back), so it isn't remounted. */}
      <TourEditor
        key={record.id}
        initial={record}
        canEdit={canChange(user, "tours", record.createdById)}
        reviews={{
          items: hasPermission(user, "reviews:view") ? await reviewsForSubjectAdmin(user, reviewSubject, record.slug) : null,
          canAdd: hasPermission(user, "reviews:edit_own"),
          canEditAll: hasPermission(user, "reviews:edit"),
          userId: user.id,
          today: businessToday(),
        }}
        relatedChoices={await relatedChoices(record.slug)}
        labels={await getLabels()}
        destinations={await destinationChoices()}
        themes={await getThemeLists()}
        hotels={await hotelChoices()}
        attractions={await attractionChoices()}
        linkPages={await linkablePages()}
      />

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="tour" id={record.id} />
      </div>
    </div>
  );
}
