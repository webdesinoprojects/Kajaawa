import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { FARE_KINDS, type FareItems, type FareKind } from "@/features/cab-booking/cab-fares-admin.schema";
import { FareEditor } from "@/features/cab-booking/components/admin/fare-editor";
import { FARE_TABS } from "@/features/cab-booking/components/admin/fare-frame";
import { RemoveButton } from "@/features/cab-booking/components/admin/remove-button";
import { fareFormOptions, getFare } from "@/features/cab-booking/server/cab-fares-admin.service";
import { canChange, hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Cab fares" };

const TITLES: { [K in FareKind]: { new: string; of: (item: FareItems[K]) => string; remove: string; warning: string } } = {
  routes: { new: "New route", of: (r) => `${r.from} → ${r.to}`, remove: "Remove route", warning: "The search will ask visitors to call for this trip." },
  transfers: { new: "New airport transfer", of: (t) => `${t.airport} ⇄ ${t.area}`, remove: "Remove transfer", warning: "The search will ask visitors to call for this transfer." },
  hourly: { new: "New city with hourly packages", of: (h) => (h.city ? `${h.city}: hourly packages` : "Hourly packages with no city"), remove: "Remove city", warning: "All its hourly packages and prices are removed, and visitors can no longer choose them. To remove just one package, use Remove above its column instead." },
  vehicles: { new: "New cab type", of: (v) => v.name, remove: "Remove cab type", warning: "Only a cab with no fares, prices or stock can be removed. To take one off the website, untick “Show on the website” instead." },
};

/** <ADMIN_BASE>/cab-fares/:kind/:id/ (id "new" adds one). Needs cab_fares:view (edit to change). */
export default function FarePage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <FareView params={params} />
    </Suspense>
  );
}

async function FareView({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const user = await requirePermission("cab_fares:view");
  const { kind: raw, id } = await params;
  // Older history links: service areas are gone, their cities are in Cab inventory (25 Dec 2026).
  if (raw === "areas") redirect(ADMIN_PATHS.cabInventory);
  if (!(FARE_KINDS as readonly string[]).includes(raw)) notFound();
  const kind = raw as FareKind;
  const isNew = id === "new";
  if (isNew && !hasPermission(user, "cab_fares:edit_own")) notFound();
  const [record, options] = await Promise.all([
    isNew
      ? null
      : getFare(user, kind, id).catch((error: unknown) => {
          if (error instanceof ApiError && error.statusCode === 404) notFound();
          throw error;
        }),
    fareFormOptions(user),
  ]);
  const canEdit = !record || canChange(user, "cab_fares", record.createdById);
  const t = TITLES[kind] as unknown as (typeof TITLES)["routes"];
  const list = `${ADMIN_PATHS.cabFares}${kind}/`;
  const title = record ? t.of(record.item as FareItems["routes"]) : t.new;

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={list} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          {FARE_TABS.find((tab) => tab.id === kind)?.label}
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{title}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          {record ? `Last saved ${formatDateTime(record.updatedAt)}${record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON file)"}` : "It shows on the website as soon as you add it."}
        </p>
      </div>

      <FareEditor key={record?.id ?? "new"} kind={kind} initial={record} canEdit={canEdit} options={options} />

      {record ? (
        <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-8 lg:pl-[15rem]">
          {canEdit ? <RemoveButton url={`${ADMIN_API}/cab-fares/${kind}/${record.id}/`} label={t.remove} title={`Remove “${title}”?`} text={t.warning} backTo={list} /> : null}
          <HistoryPanel user={user} type="cab_fare" id={record.id} />
        </div>
      ) : null}
    </div>
  );
}
