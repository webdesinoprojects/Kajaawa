import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { hotelTypeLabel } from "@/content/hotels/schema";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { ExperienceStatusPill } from "@/features/experiences/components/experience-status-pill";
import { EXPERIENCE_STATUS_LABELS } from "@/features/experiences/experiences-admin.schema";
import { HOTEL_STATUS_LIST } from "@/features/hotels/hotels-admin.schema";
import type { AdminHotelRow } from "@/features/hotels/hotels-admin.types";
import { listHotelsAdmin } from "@/features/hotels/server/hotels.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Hotels" };

const BASE = ADMIN_PATHS.hotels;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...HOTEL_STATUS_LIST.map((s) => ({ id: s, label: EXPERIENCE_STATUS_LABELS[s] }))];

/** <ADMIN_BASE>/hotels/: every hotel tour packages can stay at, A–Z (16 Dec 2026). Needs tours:view. */
export default function HotelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <HotelList searchParams={searchParams} />
    </Suspense>
  );
}

async function HotelList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("tours:view");
  const query = parseListQuery(await searchParams, HOTEL_STATUS_LIST, DEFAULT_STATUS);
  const list = await listHotelsAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Hotels</h1>
          <p className="mt-2 max-w-2xl text-moss">
            The places tour packages stay at, each entered once. A published hotel with a cover photo shows as a card with its photos on every tour that stays there;
            otherwise tours show just its name.
          </p>
        </div>
        {hasPermission(user, "tours:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add hotel
          </Link>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name or place" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No hotels here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Add one, or load them with npm run content:import -- --only hotels."}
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

const kind = (h: AdminHotelRow) => [hotelTypeLabel(h.type), h.stars ? `${h.stars}★` : ""].filter(Boolean).join(" · ");
const photos = (h: AdminHotelRow) => (h.photos ? `${h.photos} photo${h.photos === 1 ? "" : "s"}` : "No photos: shown as its name");

function Rows({ items }: { items: AdminHotelRow[] }) {
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Hotel", "Place", "Photos", "Last saved", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((h) => (
              <tr key={h.id} className="relative transition-colors hover:bg-fog/50">
                <td className="max-w-md px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Thumb src={h.image} />
                    <div className="min-w-0">
                      <Link
                        href={`${BASE}${h.id}/`}
                        className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                      >
                        <span className="line-clamp-2">{h.name}</span>
                      </Link>
                      <p className="text-[0.85rem] text-moss">{kind(h)}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3 whitespace-nowrap">{h.place}</td>
                <td className={`px-5 py-3 whitespace-nowrap ${h.photos ? "" : "text-moss"}`}>{photos(h)}</td>
                <td className="px-5 py-3 whitespace-nowrap text-moss">
                  {formatDateTime(h.updatedAt)}
                  {h.updatedBy ? <p className="text-[0.85rem]">by {h.updatedBy}</p> : null}
                </td>
                <td className="px-5 py-3">
                  <ExperienceStatusPill status={h.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((h) => (
          <li key={h.id}>
            <Link href={`${BASE}${h.id}/`} className="flex gap-3 rounded-2xl border border-ink/10 bg-white p-4">
              <Thumb src={h.image} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-medium">{h.name}</p>
                  <ExperienceStatusPill status={h.status} />
                </div>
                <p className="mt-1 text-[0.88rem] text-moss">{[h.place, kind(h)].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 text-[0.8rem] text-moss">{photos(h)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
