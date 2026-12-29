import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requireUser } from "@/features/auth/server/guards";
import { UploadBox } from "@/features/media/components/upload-box";
import { GALLERY_PAGE_SIZE, MEDIA_FILTER_LABELS, MEDIA_FILTERS, MEDIA_USED_ON, MEDIA_USED_ON_LABELS, parseUsedOn, type MediaUsedOn } from "@/features/media/media-admin.schema";
import type { AdminMedia } from "@/features/media/media-admin.types";
import { listMedia } from "@/features/media/server/media.service";
import { parseListQuery } from "@/server/utils/list-query";

export const metadata: Metadata = { title: "Gallery" };

const BASE = ADMIN_PATHS.gallery;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...MEDIA_FILTERS.map((s) => ({ id: s, label: MEDIA_FILTER_LABELS[s] }))];

/** <ADMIN_BASE>/gallery/: every photo, and uploading new ones. Any staff member. */
export default function GalleryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <Gallery searchParams={searchParams} />
    </Suspense>
  );
}

async function Gallery({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const params = await searchParams;
  const query = parseListQuery(params, MEDIA_FILTERS, DEFAULT_STATUS);
  const usedOn = parseUsedOn(params.on);
  const keep = { on: usedOn ?? "" };
  const list = await listMedia(query, { usedOn });

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Gallery</h1>
      <p className="mt-2 mb-6 text-moss">Every photo on the site&apos;s pages, in one place.</p>

      <UploadBox />

      <UsedOnFilter current={usedOn} counts={list.usedOn} status={query.status} q={query.q} />

      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} keep={keep} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name, description or title" keep={keep} />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Grid items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No photos here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : usedOn ? `Photos used on ${MEDIA_USED_ON_LABELS[usedOn].toLowerCase()} show up here by themselves.` : "Photos you upload show up here."}
            clearHref={query.q ? listHref(BASE, { status: query.status, q: "" }, DEFAULT_STATUS, keep) : undefined}
          />
        )}
      </div>

      <div className="mt-5">
        <Pagination basePath={BASE} status={query.status} q={query.q} page={list.page} pageCount={list.pageCount} total={list.total} pageSize={GALLERY_PAGE_SIZE} defaultStatus={DEFAULT_STATUS} keep={keep} />
      </div>
    </div>
  );
}

/** "Used on": Hotels, Tours…, worked out from where each photo is used. Works together with the tabs and the search. */
function UsedOnFilter({ current, counts, status, q }: { current: MediaUsedOn | null; counts: Record<MediaUsedOn, number> | null; status: string; q: string }) {
  const options = [{ id: null, label: "Anywhere" }, ...MEDIA_USED_ON.map((id) => ({ id, label: MEDIA_USED_ON_LABELS[id] }))];
  return (
    <nav aria-label="Filter by where photos are used" className="mt-8 flex flex-wrap items-center gap-2">
      <span className="mr-1 text-[0.9rem] font-medium">Used on</span>
      {options.map(({ id, label }) => {
        const active = id === current;
        return (
          <Link
            key={label}
            // "Not used" and a place can't both be true: choosing a place leaves that tab.
            href={listHref(BASE, { status: id && status === "unused" ? DEFAULT_STATUS : status, q }, DEFAULT_STATUS, { on: id ?? "" })}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.88rem] transition-colors ${active ? "border-river bg-river font-medium text-cloud" : "border-ink/15 bg-white text-ink hover:border-ink/35"}`}
          >
            {label}
            {id && counts ? <span className={`font-mono text-[0.75rem] tabular-nums ${active ? "text-cloud" : "text-moss"}`}>{counts[id]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

function Grid({ items }: { items: AdminMedia[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((m) => (
        <li key={m.id}>
          <Link href={`${BASE}${m.id}/`} className="group block overflow-clip rounded-xl border border-ink/10 bg-white transition-colors hover:border-ink/30">
            {/* Already a small copy (thumbnailUrl), so next/image would only resize it twice. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.thumbnail} alt={m.alt} loading="lazy" className="aspect-[4/3] w-full bg-fog object-cover" />
            <span className="block px-3 py-2">
              <span className="block truncate text-[0.85rem] font-medium">{m.fileName}</span>
              <span className="block text-[0.78rem] text-moss">
                {/* An old-site photo may be used by pages still built from files, so "Not used" is only said of uploads. */}
                {m.usedCount ? `Used in ${m.usedCount === 1 ? "1 place" : `${m.usedCount} places`}` : m.kind === "old_site" ? "Old site photo" : "Not used"}
              </span>
              {!m.alt ? <span className="mt-0.5 block text-[0.78rem] font-medium text-alert">No description</span> : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
