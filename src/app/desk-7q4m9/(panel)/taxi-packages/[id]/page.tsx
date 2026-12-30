import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { PackageEditor } from "@/features/cab-booking/components/admin/package-editor";
import { RemoveButton } from "@/features/cab-booking/components/admin/remove-button";
import { fareFormOptions } from "@/features/cab-booking/server/cab-fares-admin.service";
import { getTaxiPackage } from "@/features/cab-booking/server/taxi-packages-admin.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import { reviewsForSubjectAdmin } from "@/features/reviews/server/reviews.service";
import { canChange, hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { businessToday } from "@/ui/business-date";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Taxi package" };

/** <ADMIN_BASE>/taxi-packages/:id/ (id "new" adds one). Needs cab_fares:view (edit to change). */
export default function TaxiPackageEditPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <View params={params} />
    </Suspense>
  );
}

async function View({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("cab_fares:view");
  const { id } = await params;
  const isNew = id === "new";
  if (isNew && !hasPermission(user, "cab_fares:edit_own")) notFound();
  const [record, options, destinations] = await Promise.all([
    isNew
      ? null
      : getTaxiPackage(user, id).catch((error: unknown) => {
          if (error instanceof ApiError && error.statusCode === 404) notFound();
          throw error;
        }),
    fareFormOptions(user),
    destinationChoices(),
  ]);
  const canEdit = !record || canChange(user, "cab_fares", record.createdById);

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.taxiPackages} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Taxi packages
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record ? record.package.title : "New taxi package"}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          {record ? `Last saved ${formatDateTime(record.updatedAt)}${record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON file)"}` : "It starts as a draft."}
        </p>
      </div>

      <PackageEditor linkPages={await linkablePages()} key={record?.id ?? "new"} initial={record} canEdit={canEdit} cabs={options.cabs} places={options.places} destinations={destinations} reviews={{
          items: !record ? [] : hasPermission(user, "reviews:view") ? await reviewsForSubjectAdmin(user, "taxi", record.slug) : null,
          canAdd: hasPermission(user, "reviews:edit_own"),
          canEditAll: hasPermission(user, "reviews:edit"),
          userId: user.id,
          today: businessToday(),
        }} />

      {record ? (
        <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-8 lg:pl-[15rem]">
          {canEdit && record.status === "draft" ? (
            <RemoveButton
              url={`${ADMIN_API}/taxi-packages/${record.id}/`}
              label="Delete draft"
              title={`Delete “${record.package.title}”?`}
              text="The package and its prices are removed for good."
              backTo={ADMIN_PATHS.taxiPackages}
            />
          ) : null}
          <HistoryPanel user={user} type="taxi_package" id={record.id} />
        </div>
      ) : null}
    </div>
  );
}
