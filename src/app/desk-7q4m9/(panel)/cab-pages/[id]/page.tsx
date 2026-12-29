import { linkablePages } from "@/features/links/server/linkable-pages";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { routeOfCabPage } from "@/features/cab-booking/server/booking-box-admin.service";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { boxPlaces } from "@/features/cab-booking/server/place-names.service";
import { CabPageEditor } from "@/features/cabs/components/editor/cab-page-editor";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import { getThemeLists } from "@/features/settings/server/settings.service";
import { cabPageLinkOptions, getCabPageAdmin } from "@/features/cabs/server/cab-pages.service";
import { reviewsForSubjectAdmin } from "@/features/reviews/server/reviews.service";
import { canChange, hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { businessToday } from "@/ui/business-date";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit cab page" };

/** <ADMIN_BASE>/cab-pages/:id/: edit a /cars/<slug>/ page; publish or unpublish. Needs cab_pages:view (edit to change). */
export default function CabPageEditPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CabPageView params={params} />
    </Suspense>
  );
}

async function CabPageView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("cab_pages:view");
  const { id } = await params;
  const [record, options] = await Promise.all([
    getCabPageAdmin(user, id).catch((error: unknown) => {
      if (error instanceof ApiError && error.statusCode === 404) notFound();
      throw error;
    }),
    cabPageLinkOptions(user),
  ]);

  const [route, fares, destinations, themes] = await Promise.all([routeOfCabPage(user, record.slug), getCabFares(), destinationChoices(), getThemeLists()]);

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.cabPages} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Cab pages
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.page.title || record.slug}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      {/* The editor keeps its own state after a save (it gets the saved record back), so it isn't remounted. */}
      <CabPageEditor linkPages={await linkablePages()} key={record.id} initial={record} canEdit={canChange(user, "cab_pages", record.createdById)} tours={options.tours} cardPrice={fares.cardFare(record.slug)} destinations={destinations} cabTypes={themes.cabs} locations={options.locations} places={await boxPlaces()} route={route} reviews={{
          items: hasPermission(user, "reviews:view") ? await reviewsForSubjectAdmin(user, "cab", record.slug) : null,
          canAdd: hasPermission(user, "reviews:edit_own"),
          canEditAll: hasPermission(user, "reviews:edit"),
          userId: user.id,
          today: businessToday(),
        }} />

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="cab_page" id={record.id} />
      </div>
    </div>
  );
}
