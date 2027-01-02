import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { DestinationListPageEditor } from "@/features/settings/components/destination-list-page-editor";
import { getAttractionsPageAdmin } from "@/features/settings/server/settings-admin.service";
import { tourDestinationChoices } from "@/features/destinations/server/destinations.service";
import { hasPermission } from "@/server/auth/permissions";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "The /attractions/ page" };

/** <ADMIN_BASE>/home-page/attractions-page/: the attraction list page's heading, destination cards and search text. Needs home:view (edit to change). */
export default function AttractionsPageSettingsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <AttractionsPageView />
    </Suspense>
  );
}

async function AttractionsPageView() {
  const user = await requirePermission("home:view");
  const [record, destinations] = await Promise.all([getAttractionsPageAdmin(user), tourDestinationChoices()]);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.homePage} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Home page
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">The /attractions/ page</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          On the website while at least one attraction is published; a save shows there at once. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : ""}
        </p>
      </div>
      <DestinationListPageEditor page="attractions" linkPages={await linkablePages()} key={record.id} initial={record} canEdit={hasPermission(user, "home:edit")} destinations={destinations} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
