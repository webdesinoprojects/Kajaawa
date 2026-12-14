import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requireUser } from "@/features/auth/server/guards";
import { UploadBox } from "@/features/media/components/upload-box";
import { GALLERY_PAGE_SIZE, MEDIA_FILTER_LABELS, MEDIA_FILTERS } from "@/features/media/media-admin.schema";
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
  const query = parseListQuery(await searchParams, MEDIA_FILTERS, DEFAULT_STATUS);
  const list = await listMedia(query);

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Gallery</h1>
      <p className="mt-2 mb-6 text-moss">Every photo on the site&apos;s pages, in one place.</p>

      <UploadBox />

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name, description or title" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Grid items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No photos here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Photos you upload show up here."}
            clearHref={query.q ? listHref(BASE, { status: query.status, q: "" }, DEFAULT_STATUS) : undefined}
          />
        )}
      </div>

      <div className="mt-5">
        <Pagination basePath={BASE} status={query.status} q={query.q} page={list.page} pageCount={list.pageCount} total={list.total} pageSize={GALLERY_PAGE_SIZE} defaultStatus={DEFAULT_STATUS} />
      </div>
    </div>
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
