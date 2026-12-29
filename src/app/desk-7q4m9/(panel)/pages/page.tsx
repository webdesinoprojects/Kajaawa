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
import { CATEGORY_LABELS, PAGE_STATUS_LABELS, PAGE_LIST_KINDS, PAGE_STATUS_LIST, pageKindOf } from "@/features/pages/pages-admin.schema";
import type { AdminPageRow } from "@/features/pages/pages-admin.types";
import { listPagesAdmin } from "@/features/pages/server/pages.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Pages" };

const BASE = ADMIN_PATHS.pages;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...PAGE_STATUS_LIST.map((s) => ({ id: s, label: PAGE_STATUS_LABELS[s] }))];

/** <ADMIN_BASE>/pages/: the old-site pages in the database (package lists, guides, the route guide). Needs pages:view. */
export default function PagesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PageList searchParams={searchParams} />
    </Suspense>
  );
}

async function PageList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("pages:view");
  const params = await searchParams;
  const query = parseListQuery(params, PAGE_STATUS_LIST, DEFAULT_STATUS);
  const kind = pageKindOf(params.kind);
  const list = await listPagesAdmin(user, query, kind);
  const keep = { kind: kind ?? "" };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Pages</h1>
          <p className="mt-2 max-w-2xl text-moss">
            The tour package lists, travel guides and the route guide. Only published ones are on the website. The company and legal pages are under{" "}
            <Link href={ADMIN_PATHS.companyPages} className="font-medium text-river underline underline-offset-2">
              Company &amp; legal
            </Link>
            ; the taxi and places pages are added here later.
          </p>
        </div>
        {hasPermission(user, "pages:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add page
          </Link>
        ) : null}
      </div>

      <nav aria-label="Filter by kind of page" className="mt-8 flex flex-wrap gap-2">
        {[null, ...PAGE_LIST_KINDS].map((value) => {
          const active = value === kind;
          return (
            <Link
              key={value ?? "all"}
              href={listHref(BASE, { status: query.status, q: query.q }, DEFAULT_STATUS, { kind: value ?? "" })}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[0.88rem] transition-colors ${
                active ? "border-ink bg-ink font-medium text-fog" : "border-ink/15 bg-white text-moss hover:border-ink/35 hover:text-ink"
              }`}
            >
              {value ? CATEGORY_LABELS[value] : "All kinds"}
              <span className="font-mono text-[0.72rem] tabular-nums opacity-70">{list.kinds[value ?? "all"] ?? 0}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} keep={keep} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Title or address" keep={keep} />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No pages here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Run npm run content:import -- --only tours --only pages to load the pages from the JSON files, or add one."}
            clearHref={query.q ? listHref(BASE, { status: query.status, q: "" }, DEFAULT_STATUS, keep) : undefined}
          />
        )}
      </div>

      <div className="mt-5">
        <Pagination basePath={BASE} status={query.status} q={query.q} page={list.page} pageCount={list.pageCount} total={list.total} pageSize={PAGE_SIZE} defaultStatus={DEFAULT_STATUS} keep={keep} />
      </div>
    </div>
  );
}

/** Fixed pages (the header and footer link to them) can be edited but not unpublished or moved. */
function FixedMark() {
  return (
    <p className="text-[0.8rem]" title="The header and footer link to this page, so it can't be unpublished or moved.">
      Fixed
    </p>
  );
}

function Rows({ items }: { items: AdminPageRow[] }) {
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Page", "Kind", "Last saved", "Status"].map((h) => (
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
                  <p className="font-mono text-[0.8rem] text-moss">{p.path}</p>
                </td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">
                  {CATEGORY_LABELS[p.category]}
                  {p.locked ? <FixedMark /> : null}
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
              <p className="mt-1 font-mono text-[0.8rem] text-moss">{p.path}</p>
              <p className="mt-1 text-[0.8rem] text-moss">
                {CATEGORY_LABELS[p.category]}
                {p.locked ? " (fixed)" : ""} · Saved {formatDateTime(p.updatedAt)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
