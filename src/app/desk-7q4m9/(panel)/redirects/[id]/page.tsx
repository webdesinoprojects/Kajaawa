import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { RedirectForm } from "@/features/redirects/components/redirect-form";
import { getRedirectAdmin } from "@/features/redirects/server/redirects.service";
import { canChange } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit redirect" };

/** <ADMIN_BASE>/redirects/:id/: change or remove a redirect. Needs redirects:view (edit to change). */
export default function RedirectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <RedirectView params={params} />
    </Suspense>
  );
}

async function RedirectView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("redirects:view");
  const { id } = await params;
  const record = await getRedirectAdmin(user, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={ADMIN_PATHS.redirects} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Redirects
      </Link>
      <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em] break-all">{record.from}</h1>
      <p className="mt-1 mb-6 text-[0.9rem] text-moss">
        Last saved {formatDateTime(record.updatedAt)}
        {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
      </p>
      <div className={`${card} p-5 sm:p-7`}>
        <RedirectForm key={record.id} initial={record} canEdit={canChange(user, "redirects", record.createdById)} />
      </div>
      <div className="mt-8">
        <HistoryPanel user={user} type="redirect" id={record.id} />
      </div>
    </div>
  );
}
