import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PublishStatusPill } from "@/features/admin-shell/components/content-editor";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { DESTINATION_STATUS_LABELS, DESTINATION_STATUS_LIST } from "@/features/destinations/destinations-admin.schema";
import type { AdminDestinationRow } from "@/features/destinations/destinations-admin.types";
import { listDestinationsAdmin } from "@/features/destinations/server/destinations.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Destinations" };

const BASE = ADMIN_PATHS.destinations;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...DESTINATION_STATUS_LIST.map((s) => ({ id: s, label: DESTINATION_STATUS_LABELS[s] }))];

/** <ADMIN_BASE>/destinations/: every destination hub, published or draft. Needs destinations:view. */
export default function DestinationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <DestinationList searchParams={searchParams} />
    </Suspense>
  );
}

async function DestinationList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("destinations:view");
  const query = parseListQuery(await searchParams, DESTINATION_STATUS_LIST, DEFAULT_STATUS);
  const list = await listDestinationsAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Destinations</h1>
          <p className="mt-2 text-moss">Destination hubs with their tours, attractions and cab cards. Only published ones are on the website.</p>
        </div>
        {hasPermission(user, "destinations:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add destination
          </Link>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name or address" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No destinations here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Run npm run content:import to load the destinations from the JSON files, or add one."}
            clearHref={query.q ? listHref(BASE, { status: query.status, q: "" }, DEFAULT_STATUS) : undefined}
          />
        )}
      </div>

      <div className="mt-5">
        <Pagination basePath={BASE} status={query.status} q={query.q} page={list.page} pageCount={list.pageCount} total={list.total} pageSize={PAGE_SIZE} defaultStatus={DEFAULT_STATUS} />
      </div>
    </div>
  );
}

function Rows({ items }: { items: AdminDestinationRow[] }) {
  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Destination", "Contents", "Last saved", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((d) => (
              <tr key={d.id} className="relative transition-colors hover:bg-fog/50">
                <td className="px-5 py-4">
                  <Link
                    href={`${BASE}${d.id}/`}
                    className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                  >
                    {d.name}
                  </Link>
                  <p className="font-mono text-[0.8rem] text-moss">/destinations/{d.slug}/</p>
                </td>
                <td className="px-5 py-4 text-moss">
                  {n(d.listingCount, "tour")} · {n(d.attractionCount, "attraction")}
                </td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">
                  {formatDateTime(d.updatedAt)}
                  {d.updatedBy ? <p className="text-[0.85rem]">by {d.updatedBy}</p> : null}
                </td>
                <td className="px-5 py-4">
                  <PublishStatusPill status={d.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((d) => (
          <li key={d.id}>
            <Link href={`${BASE}${d.id}/`} className="block rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-medium">{d.name}</p>
                <PublishStatusPill status={d.status} />
              </div>
              <p className="mt-2 text-[0.88rem] text-moss">
                {n(d.listingCount, "tour")} · {n(d.attractionCount, "attraction")}
              </p>
              <p className="mt-1 text-[0.8rem] text-moss">Saved {formatDateTime(d.updatedAt)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
