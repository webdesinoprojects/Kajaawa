import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { requirePermission } from "@/features/auth/server/guards";
import { RedirectForm } from "@/features/redirects/components/redirect-form";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add redirect" };

/** <ADMIN_BASE>/redirects/new/: add a redirect. Needs redirects:edit. */
export default function NewRedirectPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewRedirect />
    </Suspense>
  );
}

async function NewRedirect() {
  await requirePermission("redirects:edit_own");
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={ADMIN_PATHS.redirects} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Redirects
      </Link>
      <h1 className="mt-3 mb-6 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add redirect</h1>
      <div className={`${card} p-5 sm:p-7`}>
        <RedirectForm initial={null} canEdit />
      </div>
    </div>
  );
}
