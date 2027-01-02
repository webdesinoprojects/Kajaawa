import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { ATTRACTION_STATUS_LIST } from "@/features/attractions/attractions-admin.schema";
import type { AdminAttractionRow } from "@/features/attractions/attractions-admin.types";
import { listAttractionsAdmin } from "@/features/attractions/server/attractions.service";
import { requirePermission } from "@/features/auth/server/guards";
import { ExperienceStatusPill } from "@/features/experiences/components/experience-status-pill";
import { EXPERIENCE_STATUS_LABELS } from "@/features/experiences/experiences-admin.schema";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Attractions" };

const BASE = ADMIN_PATHS.attractions;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...ATTRACTION_STATUS_LIST.map((s) => ({ id: s, label: EXPERIENCE_STATUS_LABELS[s] }))];

/** <ADMIN_BASE>/attractions/: every attraction, published or draft (16 Dec 2026). Needs destinations:view. */
export default function AttractionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <AttractionList searchParams={searchParams} />
    </Suspense>
  );
}

async function AttractionList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("destinations:view");
  const query = parseListQuery(await searchParams, ATTRACTION_STATUS_LIST, DEFAULT_STATUS);
  const list = await listAttractionsAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Attractions</h1>
          <p className="mt-2 text-moss">Places to visit, each with its own page, listed in every destination it ticks. Only published ones are on the website.
            {hasPermission(user, "home:view") ? (
              <>
                {" "}
                <Link href={ADMIN_PATHS.attractionsPage} className="font-medium text-river hover:underline">
                  Edit the page that lists them all
                </Link>
                .
              </>
            ) : null}
          </p>
        </div>
        {hasPermission(user, "destinations:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add attraction
          </Link>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name, address or destination" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No attractions here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Run npm run content:import -- --only attractions to load them from the JSON files, or add one."}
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

/** A small square of the cover photo (none: an empty square). */
function Thumb({ src }: { src: string }) {
  return (
    <span className="block size-12 shrink-0 overflow-clip rounded-lg border border-ink/10 bg-fog">
      {/^(\/|https:\/\/)/.test(src) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : null}
    </span>
  );
}

function Rows({ items }: { items: AdminAttractionRow[] }) {
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Attraction", "Destinations", "Last saved", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((a) => (
              <tr key={a.id} className="relative transition-colors hover:bg-fog/50">
                <td className="max-w-md px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Thumb src={a.image} />
                    <div className="min-w-0">
                      <Link
                        href={`${BASE}${a.id}/`}
                        className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                      >
                        <span className="line-clamp-2">{a.name}</span>
                      </Link>
                      <p className="text-[0.85rem] text-moss">{[a.place, `/${a.slug}/`].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">{a.destinations.join(", ")}</td>
                <td className="px-5 py-3 whitespace-nowrap text-moss">
                  {formatDateTime(a.updatedAt)}
                  {a.updatedBy ? <p className="text-[0.85rem]">by {a.updatedBy}</p> : null}
                </td>
                <td className="px-5 py-3">
                  <ExperienceStatusPill status={a.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((a) => (
          <li key={a.id}>
            <Link href={`${BASE}${a.id}/`} className="flex gap-3 rounded-2xl border border-ink/10 bg-white p-4">
              <Thumb src={a.image} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-medium">{a.name}</p>
                  <ExperienceStatusPill status={a.status} />
                </div>
                <p className="mt-1 text-[0.88rem] text-moss">{[a.place, a.destinations.join(", ")].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 text-[0.8rem] text-moss">Saved {formatDateTime(a.updatedAt)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
