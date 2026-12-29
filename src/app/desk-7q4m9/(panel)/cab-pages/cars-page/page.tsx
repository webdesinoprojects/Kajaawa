import { linkablePages } from "@/features/links/server/linkable-pages";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { CabIndexEditor } from "@/features/cabs/components/editor/cab-page-editor";
import { cabPageLinkOptions, getCabIndexAdmin } from "@/features/cabs/server/cab-pages.service";
import { hasPermission } from "@/server/auth/permissions";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "The /cars/ page" };

/** <ADMIN_BASE>/cab-pages/cars-page/: edit the /cars/ page (always live). Needs cab_pages:view (edit to change). */
export default function CarsPageEditPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CarsPageView />
    </Suspense>
  );
}

async function CarsPageView() {
  const user = await requirePermission("cab_pages:view");
  const [record, options] = await Promise.all([getCabIndexAdmin(user), cabPageLinkOptions(user)]);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.cabPages} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Cab pages
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">The /cars/ page</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Always on the website; a save shows there at once. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>
      <CabIndexEditor key={record.id} initial={record} canEdit={hasPermission(user, "cab_pages:edit")} tours={options.tours} linkPages={await linkablePages()} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
