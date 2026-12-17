import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { FareHeading } from "@/features/cab-booking/components/admin/fare-frame";
import { BookingSettingsEditor } from "@/features/cab-booking/components/admin/record-editors";
import { getFareRecord } from "@/features/cab-booking/server/cab-fares-admin.service";
import { hasPermission } from "@/server/auth/permissions";

export const metadata: Metadata = { title: "Cab booking settings" };

/** <ADMIN_BASE>/cab-fares/settings/. Needs cab_fares:view (edit to change). */
export default function Page() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <View />
    </Suspense>
  );
}

async function View() {
  const user = await requirePermission("cab_fares:view");
  const record = await getFareRecord(user, "settings");
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <FareHeading current="settings" />
      </div>
      <BookingSettingsEditor initial={record} canEdit={hasPermission(user, "cab_fares:edit")} destinations={await destinationChoices()} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
