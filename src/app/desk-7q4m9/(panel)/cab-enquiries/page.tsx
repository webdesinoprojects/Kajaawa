import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime, formatIsoDay } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import type { AdminCabEnquiry } from "@/features/cabs/cabs.types";
import { listCabEnquiries } from "@/features/cabs/server/cabs.service";
import { StatusPill } from "@/features/enquiry/components/status-pill";
import { ENQUIRY_STATUS_LABELS, ENQUIRY_STATUS_LIST } from "@/features/enquiry/enquiry-admin.schema";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";

export const metadata: Metadata = { title: "Cab enquiries" };

const BASE = ADMIN_PATHS.cabEnquiries;
const DEFAULT_STATUS = "new";
const TABS = [...ENQUIRY_STATUS_LIST.map((s) => ({ id: s, label: ENQUIRY_STATUS_LABELS[s] })), { id: "all", label: "All" }];

/** <ADMIN_BASE>/cab-enquiries/: cab queries from the website. Needs cab_enquiries:view. */
export default function CabEnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CabEnquiryList searchParams={searchParams} />
    </Suspense>
  );
}

async function CabEnquiryList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("cab_enquiries:view");
  const query = parseListQuery(await searchParams, ENQUIRY_STATUS_LIST, DEFAULT_STATUS);
  const list = await listCabEnquiries(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Cab enquiries</h1>
      <p className="mt-2 text-moss">Cab queries from the website. Newest first.</p>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name, phone, place or vehicle" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : query.status === "new" ? "No new cab enquiries" : "Nothing here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : query.status === "new" ? "You're all caught up." : "No cab enquiries with this status yet."}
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

function Rows({ items }: { items: AdminCabEnquiry[] }) {
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Route", "Pickup", "Vehicle", "Customer", "Received", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((c) => (
              <tr key={c.id} className="relative transition-colors hover:bg-fog/50">
                <td className="px-5 py-4">
                  <Link
                    href={`${BASE}${c.id}/`}
                    className={`after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin ${c.status === "new" ? "font-semibold" : "font-medium"}`}
                  >
                    {c.pickup} → {c.drop}
                  </Link>
                </td>
                <td className="px-5 py-4 whitespace-nowrap">
                  {formatIsoDay(c.date)}
                  <p className="text-[0.85rem] text-moss">{c.time}</p>
                </td>
                <td className="px-5 py-4">{c.vehicle}</td>
                <td className="px-5 py-4">
                  {c.name}
                  <p className="text-[0.85rem] whitespace-nowrap text-moss">
                    {c.countryCode} {c.phone}
                  </p>
                </td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">{formatDateTime(c.createdAt)}</td>
                <td className="px-5 py-4">
                  <StatusPill status={c.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((c) => (
          <li key={c.id}>
            <Link href={`${BASE}${c.id}/`} className="block rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <p className={`min-w-0 ${c.status === "new" ? "font-semibold" : "font-medium"}`}>
                  {c.pickup} → {c.drop}
                </p>
                <StatusPill status={c.status} />
              </div>
              <p className="mt-2 text-[0.88rem]">
                {formatIsoDay(c.date)}, {c.time} · {c.vehicle}
              </p>
              <p className="mt-1 text-[0.85rem] text-moss">
                {c.name} · {c.countryCode} {c.phone}
              </p>
              <p className="mt-1 text-[0.8rem] text-moss">Received {formatDateTime(c.createdAt)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
