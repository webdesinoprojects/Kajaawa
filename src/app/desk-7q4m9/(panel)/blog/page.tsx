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
import { BLOG_STATUS_LABELS, BLOG_STATUS_LIST } from "@/features/blog/blog-admin.schema";
import { formatBlogDate } from "@/features/blog/format";
import { listPostsAdmin } from "@/features/blog/server/blog-admin.service";
import { hasPermission } from "@/server/auth/permissions";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Blog" };

const BASE = ADMIN_PATHS.blog;
const DEFAULT_STATUS = "all";
const TABS = [{ id: "all", label: "All" }, ...BLOG_STATUS_LIST.map((s) => ({ id: s, label: BLOG_STATUS_LABELS[s] }))];

/** <ADMIN_BASE>/blog/: every post, published or draft, newest first. Needs blog:view. */
export default function BlogAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PostList searchParams={searchParams} />
    </Suspense>
  );
}

async function PostList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("blog:view");
  const query = parseListQuery(await searchParams, BLOG_STATUS_LIST, DEFAULT_STATUS);
  const list = await listPostsAdmin(user, query);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Blog</h1>
          <p className="mt-2 text-moss">Travel articles on /blog/. Only published ones are on the website.</p>
        </div>
        {hasPermission(user, "blog:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Write a post
          </Link>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_STATUS} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_STATUS} placeholder="Title or address" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <ul className="divide-y divide-ink/10 overflow-clip rounded-2xl border border-ink/10 bg-white">
            {list.items.map((p) => (
              <li key={p.id} className="relative transition-colors hover:bg-fog/50">
                <div className="flex flex-col gap-2 px-5 py-4 md:flex-row md:items-center md:gap-4">
                  <div className="min-w-0 md:flex-1">
                    <Link href={`${BASE}${p.id}/`} className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin">
                      {p.title}
                    </Link>
                    <p className="font-mono text-[0.8rem] break-all text-moss">/blog/{p.slug}/</p>
                  </div>
                  <p className="shrink-0 text-[0.88rem] text-moss md:w-40">
                    {p.publishedOn ? formatBlogDate(p.publishedOn) : "No date"}
                    <span className="block">{p.author}</span>
                  </p>
                  <p className="shrink-0 text-[0.82rem] text-moss md:w-44">
                    Saved {formatDateTime(p.updatedAt)}
                    {p.updatedBy ? <span className="block">by {p.updatedBy}</span> : null}
                  </p>
                  <span className="shrink-0 md:w-24">
                    <PublishStatusPill status={p.status} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyList
            title={query.q ? "No matches" : "No posts here"}
            text={query.q ? `Nothing matches “${query.q}” here.` : "Write one with the button above."}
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
