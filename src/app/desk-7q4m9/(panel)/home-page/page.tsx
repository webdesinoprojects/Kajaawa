import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { picksFromTicks } from "@/features/home/home-row-picks";
import { HomeEditor } from "@/features/settings/components/home-editor";
import { getHomeAdmin, homeOptions } from "@/features/settings/server/settings-admin.service";
import { hasPermission } from "@/server/auth/permissions";

export const metadata: Metadata = { title: "Home page" };

/** <ADMIN_BASE>/home-page/: edit the home page (always live). Needs home:view (edit to change). */
export default function HomeSettingsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <HomeSettingsView />
    </Suspense>
  );
}

async function HomeSettingsView() {
  const user = await requirePermission("home:view");
  const [stored, options] = await Promise.all([getHomeAdmin(user), homeOptions(user)]);
  // Rows not switched to picked cards yet start with the cards they show today (19 Dec 2026).
  const record = {
    ...stored,
    content: { ...stored.content, pageRows: (stored.content.pageRows ?? []).map((row) => (row.picks ? row : { ...row, picks: picksFromTicks(row, options.rowPages) })) },
  };
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Home page</h1>
        <p className="mt-2 mb-6 text-moss">
          Always on the website; a save shows there at once. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the files)"}
        </p>
      </div>
      <HomeEditor key={record.id} initial={record} canEdit={hasPermission(user, "home:edit")} options={options} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
