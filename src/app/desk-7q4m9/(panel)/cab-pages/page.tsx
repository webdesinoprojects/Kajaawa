import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { cabPath } from "@/content/cabs/slugs";
import { PublishStatusPill } from "@/features/admin-shell/components/content-editor";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card, primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { CAB_PAGE_STATUS_LABELS, CAB_PAGE_STATUS_LIST } from "@/features/cabs/cab-pages-admin.schema";
import type { AdminCabPageRow } from "@/features/cabs/cab-pages-admin.types";
import { listCabPagesAdmin } from "@/features/cabs/server/cab-pages.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { ArrowRightIcon, PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Cab pages" };

const BASE = ADMIN_PATHS.cabPages;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...CAB_PAGE_STATUS_LIST.map((s) => ({ id: s, label: CAB_PAGE_STATUS_LABELS[s] }))];

/** <ADMIN_BASE>/cab-pages/: every /cars/<slug>/ page, plus links to the /cars/ page and the booking form's options. Needs cab_pages:view. */
export default function CabPagesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CabPageList searchParams={searchParams} />
    </Suspense>
  );
}

async function CabPageList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("cab_pages:view");
  const query = parseListQuery(await searchParams, CAB_PAGE_STATUS_LIST, DEFAULT_STATUS);
  const list = await listCabPagesAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Cab pages</h1>
          <p className="mt-2 text-moss">The /cars/ route pages. Only published ones are on the website. Fares come from the booking system, not from here.</p>
        </div>
        {hasPermission(user, "cab_pages:edit") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add cab page
          </Link>
        ) : null}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <SettingLink href={`${BASE}cars-page/`} title="The /cars/ page" text="Its title, search engine text and article." />
        <SettingLink href={`${BASE}form/`} title="Booking form options" text="Pickup and drop places, times, vehicles: what a cab enquiry may choose." />
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Title or address" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No cab pages here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Run npm run content:import to load the cab pages from the JSON files, or add one."}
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

function SettingLink({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link href={href} className={`${card} group flex items-center justify-between gap-4 p-5 transition-colors hover:border-ink/25`}>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-[0.88rem] text-moss">{text}</span>
      </span>
      <ArrowRightIcon className="shrink-0 text-moss transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
    </Link>
  );
}

function Rows({ items }: { items: AdminCabPageRow[] }) {
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Cab page", "Last saved", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((p) => (
              <tr key={p.id} className="relative transition-colors hover:bg-fog/50">
                <td className="px-5 py-4">
                  <Link
                    href={`${BASE}${p.id}/`}
                    className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                  >
                    {p.title}
                  </Link>
                  <p className="font-mono text-[0.8rem] text-moss">{cabPath(p.slug)}</p>
                </td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">
                  {formatDateTime(p.updatedAt)}
                  {p.updatedBy ? <p className="text-[0.85rem]">by {p.updatedBy}</p> : null}
                </td>
                <td className="px-5 py-4">
                  <PublishStatusPill status={p.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((p) => (
          <li key={p.id}>
            <Link href={`${BASE}${p.id}/`} className="block rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-medium">{p.title}</p>
                <PublishStatusPill status={p.status} />
              </div>
              <p className="mt-1 font-mono text-[0.8rem] text-moss">{cabPath(p.slug)}</p>
              <p className="mt-1 text-[0.8rem] text-moss">Saved {formatDateTime(p.updatedAt)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
