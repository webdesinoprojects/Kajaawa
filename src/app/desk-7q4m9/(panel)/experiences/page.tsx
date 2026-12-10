import { ContentTypeTag } from "@/features/admin-shell/components/content-type-tag";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { ExperienceStatusPill } from "@/features/experiences/components/experience-status-pill";
import { EXPERIENCE_STATUS_LABELS, EXPERIENCE_STATUS_LIST } from "@/features/experiences/experiences-admin.schema";
import type { AdminExperienceRow } from "@/features/experiences/experiences-admin.types";
import { formatInr } from "@/features/experiences/format";
import { listExperiencesAdmin } from "@/features/experiences/server/experiences.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Experiences" };

const BASE = ADMIN_PATHS.experiences;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...EXPERIENCE_STATUS_LIST.map((s) => ({ id: s, label: EXPERIENCE_STATUS_LABELS[s] }))];

/** <ADMIN_BASE>/experiences/: every experience page, published or draft. Needs experiences:view. */
export default function ExperiencesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ExperienceList searchParams={searchParams} />
    </Suspense>
  );
}

async function ExperienceList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("experiences:view");
  const query = parseListQuery(await searchParams, EXPERIENCE_STATUS_LIST, DEFAULT_STATUS);
  const list = await listExperiencesAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Experiences</h1>
          <p className="mt-2 text-moss">Bookable trips with packages and prices. Only published ones are on the website.</p>
        </div>
        {hasPermission(user, "experiences:edit") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add experience
          </Link>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Title, place or address" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No experiences here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Run npm run content:import to load the experiences from the JSON files, or add one."}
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

function Rows({ items }: { items: AdminExperienceRow[] }) {
  const packages = (n: number) => `${n} package${n === 1 ? "" : "s"}`;
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Experience", "From", "Last saved", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((e) => (
              <tr key={e.id} className="relative transition-colors hover:bg-fog/50">
                <td className="max-w-md px-5 py-4">
                  <Link
                    href={`${BASE}${e.id}/`}
                    className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                  >
                    <span className="line-clamp-2">{e.title}</span>
                  </Link>
                  <p className="flex flex-wrap items-center gap-2 text-[0.85rem] text-moss">
                    <ContentTypeTag kind="experience" />
                    {[e.location, packages(e.packageCount)].filter(Boolean).join(" · ")}
                  </p>
                </td>
                <td className="px-5 py-4 whitespace-nowrap tabular-nums">{formatInr(e.fromPrice)}</td>
                <td className="px-5 py-4 whitespace-nowrap text-moss">
                  {formatDateTime(e.updatedAt)}
                  {e.updatedBy ? <p className="text-[0.85rem]">by {e.updatedBy}</p> : null}
                </td>
                <td className="px-5 py-4">
                  <ExperienceStatusPill status={e.status} />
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
                <p className="min-w-0 font-medium">{e.title}</p>
                <ExperienceStatusPill status={e.status} />
              </div>
              <div className="mt-1.5">
                <ContentTypeTag kind="experience" />
              </div>
              <p className="mt-2 text-[0.88rem] text-moss">
                {[e.location, packages(e.packageCount), `from ${formatInr(e.fromPrice)}`].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1 text-[0.8rem] text-moss">Saved {formatDateTime(e.updatedAt)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
