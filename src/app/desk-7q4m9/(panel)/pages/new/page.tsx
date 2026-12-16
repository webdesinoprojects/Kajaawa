import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { PageEditor } from "@/features/pages/components/editor/page-editor";
import { pageLinkOptions } from "@/features/pages/server/pages.service";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add page" };

/** <ADMIN_BASE>/pages/new/: add a page (a package list, a guide or a route guide). It starts as a draft. Needs pages:edit. */
export default function NewPagePage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewPage />
    </Suspense>
  );
}

async function NewPage() {
  const user = await requirePermission("pages:edit");
  const [options, home] = await Promise.all([pageLinkOptions(user), getHomeSettings()]);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.pages} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Pages
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add page</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. Publish it from its page when it&apos;s ready.</p>
      </div>
      <PageEditor initial={null} canEdit tours={options.tours} homeRows={home.pageRows.map((r) => ({ id: r.id, title: r.title }))} />
    </div>
  );
}
