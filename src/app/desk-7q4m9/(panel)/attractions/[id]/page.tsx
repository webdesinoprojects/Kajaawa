import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { AttractionEditor } from "@/features/attractions/components/attraction-editor";
import { getAttractionAdmin } from "@/features/attractions/server/attractions.service";
import { attractionVisitors } from "@/features/attractions/server/day-attractions";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { canChange } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit attraction" };

/** <ADMIN_BASE>/attractions/:id/: edit an attraction; publish or unpublish. Needs destinations:view (edit to change). */
export default function AttractionPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <AttractionView params={params} />
    </Suspense>
  );
}

async function AttractionView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("destinations:view");
  const { id } = await params;
  const [record, destinations, labels, themes] = await Promise.all([
    getAttractionAdmin(user, id).catch((error: unknown) => {
      if (error instanceof ApiError && error.statusCode === 404) notFound();
      throw error;
    }),
    destinationChoices(),
    getLabels(),
    getThemeLists(),
  ]);

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.attractions} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Attractions
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.attraction.name || record.slug}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      {/* The editor keeps its own state after a save (it gets the saved record back), so it isn't remounted. */}
      <AttractionEditor linkPages={await linkablePages()} key={record.id} initial={record} canEdit={canChange(user, "destinations", record.createdById)} destinations={destinations} labels={labels} themes={themes.attractions} visitors={await attractionVisitors(record.slug)} />

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="attraction" id={record.id} />
      </div>
    </div>
  );
}
