import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { CabFormEditor } from "@/features/cabs/components/editor/cab-form-editor";
import { getCabFormAdmin } from "@/features/cabs/server/cab-pages.service";
import { hasPermission } from "@/server/auth/permissions";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Booking form options" };

/** <ADMIN_BASE>/cab-pages/form/: the cab booking form's options. Needs cab_pages:view (edit to change). */
export default function CabFormPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CabFormView />
    </Suspense>
  );
}

async function CabFormView() {
  const user = await requirePermission("cab_pages:view");
  const record = await getCabFormAdmin(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.cabPages} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Cab pages
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">Booking form options</h1>
        <p className="mt-1 mb-6 max-w-3xl text-[0.9rem] text-moss">
          The choices in the cab “Send Query” form. A cab enquiry is only accepted with values from these lists. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}.
        </p>
      </div>
      <CabFormEditor key={record.id} initial={record} canEdit={hasPermission(user, "cab_pages:edit")} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
