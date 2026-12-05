import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime, formatIsoDay } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { StatusPill } from "@/features/enquiry/components/status-pill";
import { ENQUIRY_STATUS_LABELS, ENQUIRY_STATUS_LIST } from "@/features/enquiry/enquiry-admin.schema";
import type { AdminEnquiry } from "@/features/enquiry/enquiry.types";
import { listEnquiries } from "@/features/enquiry/server/enquiry.service";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";

export const metadata: Metadata = { title: "Enquiries" };

const BASE = ADMIN_PATHS.enquiries;
const DEFAULT_STATUS = "new";
const TABS = [...ENQUIRY_STATUS_LIST.map((s) => ({ id: s, label: ENQUIRY_STATUS_LABELS[s] })), { id: "all", label: "All" }];

/** <ADMIN_BASE>/enquiries/: tour and general enquiries from the website. Needs enquiries:view. */
export default function EnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <EnquiryList searchParams={searchParams} />
    </Suspense>
  );
}

async function EnquiryList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("enquiries:view");
  const query = parseListQuery(await searchParams, ENQUIRY_STATUS_LIST, DEFAULT_STATUS);
  const list = await listEnquiries(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Enquiries</h1>
      <p className="mt-2 text-moss">Tour and general queries from the website. Newest first.</p>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name, email, phone or tour" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : query.status === "new" ? "No new enquiries" : "Nothing here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : query.status === "new" ? "You're all caught up." : "No enquiries with this status yet."}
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

function Rows({ items }: { items: AdminEnquiry[] }) {
  const travellers = (e: AdminEnquiry) => `${e.adults} adult${e.adults === 1 ? "" : "s"}${e.children ? ` + ${e.children} child${e.children === 1 ? "" : "ren"}` : ""}`;
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Customer", "Travel", "Tour", "Received", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((e) => (
              <tr key={e.id} className={`relative transition-colors hover:bg-fog/50 ${e.status === "new" ? "" : "text-ink/80"}`}>
                <td className="px-5 py-4">
                  <Link
                    href={`${BASE}${e.id}/`}
                    className={`after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin ${e.status === "new" ? "font-semibold" : "font-medium"}`}
                  >
                    {e.name}
                  </Link>
                  <p className="text-[0.85rem] text-moss">{e.email}</p>
                </td>
                <td className="px-5 py-4 whitespace-nowrap">
                  {formatIsoDay(e.travelDate)}
                  <p className="text-[0.85rem] text-moss">{travellers(e)}</p>
                </td>
                <td className="max-w-56 px-5 py-4">{e.tourTitle ? <span className="line-clamp-2">{e.tourTitle}</span> : <span className="text-moss">General query</span>}</td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">{formatDateTime(e.createdAt)}</td>
                <td className="px-5 py-4">
                  <StatusPill status={e.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((e) => (
          <li key={e.id}>
            <Link href={`${BASE}${e.id}/`} className="block rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={`truncate ${e.status === "new" ? "font-semibold" : "font-medium"}`}>{e.name}</p>
                  <p className="truncate text-[0.85rem] text-moss">{e.tourTitle ?? "General query"}</p>
                </div>
                <StatusPill status={e.status} />
              </div>
              <p className="mt-3 text-[0.88rem]">
                {formatIsoDay(e.travelDate)} · {travellers(e)}
              </p>
              <p className="mt-1 text-[0.8rem] text-moss">Received {formatDateTime(e.createdAt)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
