import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requireRole } from "@/features/auth/server/guards";
import { SiteEditor } from "@/features/settings/components/site-editor";
import { getSiteAdmin } from "@/features/settings/server/settings-admin.service";

export const metadata: Metadata = { title: "Site settings" };

/** <ADMIN_BASE>/site-settings/: contact details, social links, copyright and share photo. Admins only. */
export default function SiteSettingsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <SiteSettingsView />
    </Suspense>
  );
}

async function SiteSettingsView() {
  const user = await requireRole("admin");
  const record = await getSiteAdmin(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Site settings</h1>
        <p className="mt-2 mb-6 text-moss">
          Shown on every page; a save shows there at once. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the files)"}
        </p>
      </div>
      <SiteEditor key={record.id} initial={record} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
