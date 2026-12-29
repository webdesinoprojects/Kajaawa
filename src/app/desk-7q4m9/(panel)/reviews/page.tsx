import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { requirePermission } from "@/features/auth/server/guards";
import { REVIEW_STATUS_LABELS, REVIEW_STATUS_LIST } from "@/features/reviews/reviews-admin.schema";
import type { AdminReview } from "@/features/reviews/reviews-admin.types";
import { listReviewsAdmin } from "@/features/reviews/server/reviews.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Reviews" };

const BASE = ADMIN_PATHS.reviews;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...REVIEW_STATUS_LIST.map((s) => ({ id: s, label: REVIEW_STATUS_LABELS[s] }))];

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** <ADMIN_BASE>/reviews/: every review, newest first. Needs reviews:view. */
export default function ReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ReviewList searchParams={searchParams} />
    </Suspense>
  );
}

async function ReviewList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("reviews:view");
  const query = parseListQuery(await searchParams, REVIEW_STATUS_LIST, DEFAULT_STATUS);
  const list = await listReviewsAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Reviews</h1>
          <p className="mt-2 max-w-2xl text-moss">
            Each review is written once here. One about a tour or experience shows on its page and on its destinations&apos; pages; one about a cab page or taxi package shows on its page and on its destinations&apos; Cabs page; a general one shows on the destinations it ticks.
          </p>
        </div>
        {hasPermission(user, "reviews:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add review
          </Link>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Name, words or tour address" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No reviews here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Add one with “Add review”."}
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

function Rows({ items }: { items: AdminReview[] }) {
  return (
    <ul className="divide-y divide-ink/10 overflow-clip rounded-2xl border border-ink/10 bg-white">
      {items.map((r) => (
        <li key={r.id} className="relative transition-colors hover:bg-fog/50">
          <div className="flex flex-col gap-1.5 px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link
                href={`${BASE}${r.id}/`}
                className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
              >
                {r.name}
                {r.place ? <span className="font-normal text-moss"> · {r.place}</span> : null}
              </Link>
              <span aria-label={`${r.rating} stars`} className="text-[0.85rem] text-mandarin">
                {"★".repeat(r.rating)}
                <span className="text-ink/20">{"★".repeat(5 - r.rating)}</span>
              </span>
              {r.status === "hidden" ? <span className="rounded-md bg-fog px-2 py-0.5 text-[0.75rem] font-medium text-moss">Hidden</span> : null}
              <span className="text-[0.82rem] text-moss md:ml-auto">{r.date ? dateFormat.format(new Date(`${r.date}T00:00:00Z`)) : "No date"}</span>
            </div>
            <p className="text-[0.85rem] text-river">{r.about}</p>
            <p className="line-clamp-2 text-[0.9rem] text-moss">{r.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
