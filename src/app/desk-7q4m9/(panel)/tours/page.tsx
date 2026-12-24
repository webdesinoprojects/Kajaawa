import { ContentTypeTag } from "@/features/admin-shell/components/content-type-tag";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PublishStatusPill } from "@/features/admin-shell/components/content-editor";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton, secondaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { TourFilterBar } from "@/features/tours/components/tour-filter-bar";
import { parseTourFilters } from "@/features/tours/tour-list-filters";
import { listToursAdmin } from "@/features/tours/server/tours.service";
import { isTourType, TOUR_STATUS_LABELS, TOUR_STATUS_LIST, TOUR_TYPE_PLURALS, TOUR_TYPES } from "@/features/tours/tours-admin.schema";
import type { AdminTourRow } from "@/features/tours/tours-admin.types";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Tours" };

const BASE = ADMIN_PATHS.tours;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...TOUR_STATUS_LIST.map((s) => ({ id: s, label: TOUR_STATUS_LABELS[s] }))];

/**
 * <ADMIN_BASE>/tours/: every tour, published or draft, in the order of the website's /tours/ list.
 * Tours and experiences are one list since 18 Dec 2026; "All · Tours · Experiences · Both" filters
 * it by type (`?type=`); the drop-downs by destination, theme, length, booking and label (24 Dec
 * 2026). Needs tours:view.
 */
export default function ToursPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <TourList searchParams={searchParams} />
    </Suspense>
  );
}

async function TourList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("tours:view");
  const params = await searchParams;
  const query = parseListQuery(params, TOUR_STATUS_LIST, DEFAULT_STATUS);
  const type = params.type === "both" || isTourType(params.type) ? params.type : null;
  const { filters, sort } = parseTourFilters(params);
  const keep = { type: type ?? "", ...filters, sort };
  const filtered = Object.values(filters).some(Boolean);
  const list = await listToursAdmin(user, { query, type, filters, sort });
  // Without the drop-down filters; the search, type, status and order stay.
  const unfiltered = listHref(BASE, { status: query.status, q: query.q }, DEFAULT_STATUS, { type: type ?? "", sort });

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Tours</h1>
          <p className="mt-2 text-moss">Tours and experiences, in the order of the website&apos;s tour list. Only published ones are on the website.</p>
        </div>
        {hasPermission(user, "tours:edit") ? (
          <div className="flex flex-wrap gap-2">
            <Link href={`${BASE}new/`} className={primaryButton}>
              <PlusIcon /> Add tour
            </Link>
            <Link href={`${BASE}new/?type=experience`} className={secondaryButton}>
              <PlusIcon /> Add experience
            </Link>
          </div>
        ) : null}
      </div>

      <nav aria-label="Filter by type" className="mt-8 flex flex-wrap gap-2">
        {[null, ...TOUR_TYPES, "both" as const].map((value) => {
          const active = value === type;
          return (
            <Link
              key={value ?? "all"}
              href={listHref(BASE, { status: query.status, q: query.q }, DEFAULT_STATUS, { ...keep, type: value ?? "" })}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[0.88rem] transition-colors ${
                active ? "border-ink bg-ink font-medium text-fog" : "border-ink/15 bg-white text-moss hover:border-ink/35 hover:text-ink"
              }`}
            >
              {value === "both" ? "Both" : value ? TOUR_TYPE_PLURALS[value] : "All"}
              <span className="font-mono text-[0.72rem] tabular-nums opacity-70">{list.types[value ?? "all"]}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-4">
        <TourFilterBar
          basePath={BASE}
          filters={filters}
          sort={sort}
          options={list.options}
          keep={{ type: type ?? "", status: query.status === DEFAULT_STATUS ? "" : query.status, q: query.q }}
          clearHref={unfiltered}
        />
      </div>

      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} keep={keep} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Title or address" keep={keep} />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q || filtered ? "No matches" : type === "experience" ? "No experiences here" : type === "both" ? "Nothing marked Both here" : "No tours here"}
            text={filtered ? "No tour matches all the filters you chose. Try taking one off." : query.q ? `Nothing matches “${query.q}” here.` : "Run npm run content:import to load the tours from the JSON files, or add one."}
            clearLabel={filtered ? "Clear filters" : undefined}
            clearHref={filtered ? unfiltered : query.q ? listHref(BASE, { status: query.status, q: "" }, DEFAULT_STATUS, keep) : undefined}
          />
        )}
      </div>

      <div className="mt-5">
        <Pagination basePath={BASE} status={query.status} q={query.q} page={list.page} pageCount={list.pageCount} total={list.total} pageSize={PAGE_SIZE} defaultStatus={DEFAULT_STATUS} keep={keep} />
      </div>
    </div>
  );
}

function Rows({ items }: { items: AdminTourRow[] }) {
  const facts = (t: AdminTourRow) => [t.duration, t.price ? `from ₹${t.price}` : ""].filter(Boolean).join(" · ") || "No duration or price";
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Tour", "Duration and price", "Last saved", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((t) => (
              <tr key={t.id} className="relative transition-colors hover:bg-fog/50">
                <td className="px-5 py-4">
                  <Link
                    href={`${BASE}${t.id}/`}
                    className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                  >
                    {t.title}
                  </Link>
                  <p className="flex flex-wrap items-center gap-2 font-mono text-[0.8rem] text-moss">
                    <ContentTypeTag kind={t.both ? "both" : t.type} />/tours/{t.slug}/
                  </p>
                  {t.tags.length ? <p className="mt-0.5 text-[0.82rem] text-moss">{t.tags.join(" · ")}</p> : null}
                </td>
                <td className="px-5 py-4 text-moss">{facts(t)}</td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">
                  {formatDateTime(t.updatedAt)}
                  {t.updatedBy ? <p className="text-[0.85rem]">by {t.updatedBy}</p> : null}
                </td>
                <td className="px-5 py-4">
                  <PublishStatusPill status={t.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((t) => (
          <li key={t.id}>
            <Link href={`${BASE}${t.id}/`} className="block rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-medium">{t.title}</p>
                <PublishStatusPill status={t.status} />
              </div>
              <div className="mt-1.5">
                <ContentTypeTag kind={t.both ? "both" : t.type} />
              </div>
              <p className="mt-2 text-[0.88rem] text-moss">{facts(t)}</p>
              {t.tags.length ? <p className="mt-1 text-[0.82rem] text-moss">{t.tags.join(" · ")}</p> : null}
              <p className="mt-1 text-[0.8rem] text-moss">Saved {formatDateTime(t.updatedAt)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
