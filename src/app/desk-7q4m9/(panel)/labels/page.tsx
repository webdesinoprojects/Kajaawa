import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requireRole } from "@/features/auth/server/guards";
import { LabelsEditor } from "@/features/settings/components/labels-editor";
import { listLabelItems } from "@/features/settings/server/label-items.service";
import { getLabelsAdmin } from "@/features/settings/server/settings-admin.service";

export const metadata: Metadata = { title: "Labels" };

/** <ADMIN_BASE>/labels/: the labels tours, experiences and attractions tick (Popular, Recommended…). Admins only. */
export default function LabelsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <LabelsView />
    </Suspense>
  );
}

async function LabelsView() {
  const user = await requireRole("admin");
  const [record, items] = await Promise.all([getLabelsAdmin(user), listLabelItems(user)]);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Labels</h1>
        <p className="mt-2 mb-6 text-moss">
          Mark tours, experiences and attractions as Popular, Recommended, New… A save shows on the site at once. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (the starting list)"}
        </p>
      </div>
      <LabelsEditor key={record.id} initial={record} items={items} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
