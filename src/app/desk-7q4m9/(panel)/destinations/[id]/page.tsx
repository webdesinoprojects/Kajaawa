import { linkablePages } from "@/features/links/server/linkable-pages";
import { attractionRowChoices } from "@/features/destinations/server/attraction-row-choices";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { attractionsOfDestination } from "@/features/attractions/server/attractions.service";
import { blogRowOptions } from "@/features/blog/server/blog-admin.service";
import { DestinationEditor } from "@/features/destinations/components/editor/destination-editor";
import { destinationLinkOptions, getDestinationAdmin } from "@/features/destinations/server/destinations.service";
import { attractionThemePageChoices, experienceThemePageChoices, themePageChoices } from "@/features/destinations/server/theme-pages";
import { canChange } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit destination" };

/** <ADMIN_BASE>/destinations/:id/: edit every part of a destination; publish or unpublish. Needs destinations:view (edit to change). */
export default function DestinationPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <DestinationView params={params} />
    </Suspense>
  );
}

async function DestinationView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("destinations:view");
  const { id } = await params;
  const [record, options] = await Promise.all([
    getDestinationAdmin(user, id).catch((error: unknown) => {
      if (error instanceof ApiError && error.statusCode === 404) notFound();
      throw error;
    }),
    destinationLinkOptions(user),
  ]);

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.destinations} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Destinations
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.destination.name || record.slug}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      {/* The editor keeps its own state after a save (it gets the saved record back), so it isn't remounted. */}
      <DestinationEditor key={record.id} initial={record} canEdit={canChange(user, "destinations", record.createdById)} tours={options.tours} experiences={options.experiences} cabPages={options.cabPages} labels={options.labels} blogPosts={await blogRowOptions(user)} attractionRecords={await attractionsOfDestination(user, record.slug)} linkPages={await linkablePages()} themePages={await themePageChoices(record.slug, record.destination.name)} experienceThemePages={await experienceThemePageChoices(record.slug, record.destination.name)} attractionThemePages={await attractionThemePageChoices(record.slug, record.destination.name)} rowChoices={await attractionRowChoices()} />

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="destination" id={record.id} />
      </div>
    </div>
  );
}
