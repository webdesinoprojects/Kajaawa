import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { REDIRECT_KIND_LABELS, REDIRECT_KIND_LIST } from "@/features/redirects/redirects-admin.schema";
import type { AdminRedirect } from "@/features/redirects/redirects-admin.types";
import { listRedirectsAdmin } from "@/features/redirects/server/redirects.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { ArrowRightIcon, PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Redirects" };

const BASE = ADMIN_PATHS.redirects;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...REDIRECT_KIND_LIST.map((s) => ({ id: s, label: REDIRECT_KIND_LABELS[s] }))];

/** <ADMIN_BASE>/redirects/: old addresses that send visitors to new ones. Needs redirects:view. */
export default function RedirectsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <RedirectList searchParams={searchParams} />
    </Suspense>
  );
}

async function RedirectList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("redirects:view");
  const query = parseListQuery(await searchParams, REDIRECT_KIND_LIST, DEFAULT_STATUS);
  const list = await listRedirectsAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Redirects</h1>
          <p className="mt-2 text-moss">Old addresses that send visitors (and search engines) to a new one. Changes work within about 15 seconds.</p>
        </div>
        {hasPermission(user, "redirects:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add redirect
          </Link>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Old or new address" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No redirects here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Add one when a page moves to a new address."}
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

function Rows({ items }: { items: AdminRedirect[] }) {
  return (
    <ul className="divide-y divide-ink/10 overflow-clip rounded-2xl border border-ink/10 bg-white">
      {items.map((r) => (
        <li key={r.id} className="relative transition-colors hover:bg-fog/50">
          <div className="flex flex-col gap-2 px-5 py-4 md:flex-row md:items-center md:gap-4">
            <Link
              href={`${BASE}${r.id}/`}
              className="min-w-0 font-mono text-[0.88rem] break-all after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin md:flex-1"
            >
              {r.from}
            </Link>
            <ArrowRightIcon aria-hidden="true" className="hidden shrink-0 text-moss md:block" />
            <span className="min-w-0 font-mono text-[0.88rem] break-all text-moss md:flex-1">{r.to}</span>
            <span className="shrink-0 rounded-md bg-fog px-2 py-0.5 text-[0.78rem] font-medium text-river">{r.status}</span>
            <span className="shrink-0 text-[0.82rem] text-moss md:w-44 md:text-right">
              {formatDateTime(r.updatedAt)}
              {r.updatedBy ? ` · ${r.updatedBy}` : ""}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
