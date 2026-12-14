import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requireRole } from "@/features/auth/server/guards";
import { ThemesEditor } from "@/features/settings/components/themes-editor";
import { getThemesAdmin } from "@/features/settings/server/settings-admin.service";

export const metadata: Metadata = { title: "Themes" };

/** <ADMIN_BASE>/themes/: the themes tours and experiences tick (Waterfalls, Family…). Admins only. */
export default function ThemesPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ThemesView />
    </Suspense>
  );
}

async function ThemesView() {
  const user = await requireRole("admin");
  const record = await getThemesAdmin(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Themes</h1>
        <p className="mt-2 mb-6 text-moss">
          One list for tours and experiences: the filter chips on destination pages. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (the starting list)"}
        </p>
      </div>
      <ThemesEditor key={record.id} initial={record} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
