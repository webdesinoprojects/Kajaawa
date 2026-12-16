import type { Metadata } from "next";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, Pagination, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { AUDIT_TARGET_TYPES } from "@/features/audit/audit.types";
import { AuditTimeline } from "@/features/audit/components/audit-timeline";
import { listAudit } from "@/features/audit/server/audit.service";
import { requireRole } from "@/features/auth/server/guards";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";

export const metadata: Metadata = { title: "Activity" };

const BASE = ADMIN_PATHS.activity;
const DEFAULT = "all";
const TABS = [
  { id: "all", label: "All" },
  { id: "enquiry", label: "Enquiries" },
  { id: "cab_enquiry", label: "Cab enquiries" },
  { id: "booking", label: "Bookings" },
  { id: "experience", label: "Experiences" },
  { id: "destination", label: "Destinations" },
  { id: "attraction", label: "Attractions" },
  { id: "tour", label: "Tours" },
  { id: "blog_post", label: "Blog" },
  { id: "review", label: "Reviews" },
  { id: "cab_page", label: "Cab pages" },
  { id: "cab_fare", label: "Cab fares" },
  { id: "taxi_package", label: "Taxi packages" },
  { id: "page", label: "Pages" },
  { id: "redirect", label: "Redirects" },
  { id: "content_setting", label: "Settings" },
  { id: "media", label: "Gallery" },
  { id: "staff", label: "Staff" },
];

/** <ADMIN_BASE>/activity/: every change made in the admin, newest first. Admins only. */
export default function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <Activity searchParams={searchParams} />
    </Suspense>
  );
}

async function Activity({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireRole("admin");
  const query = { ...parseListQuery(await searchParams, AUDIT_TARGET_TYPES, DEFAULT), q: "" };
  const list = await listAudit(user, query);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Activity</h1>
      <p className="mt-2 text-moss">Every change made in the admin: who, what and when. Newest first.</p>

      <div className="mt-8">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q="" defaultStatus={DEFAULT} />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <div className={`${card} p-6`}>
            <AuditTimeline entries={list.items} linkTargets />
          </div>
        ) : (
          <EmptyList title="Nothing yet" text="Changes to enquiries, staff and passwords will show up here." />
        )}
      </div>

      <div className="mt-5">
        <Pagination basePath={BASE} status={query.status} q="" page={list.page} pageCount={list.pageCount} total={list.total} pageSize={PAGE_SIZE} defaultStatus={DEFAULT} />
      </div>
    </div>
  );
}
