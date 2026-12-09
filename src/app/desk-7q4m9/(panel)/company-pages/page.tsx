import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { listFixedPagesAdmin } from "@/features/pages/server/pages.service";
import { ArrowRightIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Company & legal" };

/** <ADMIN_BASE>/company-pages/: About Us, Contact Us, Privacy Policy and Terms. Needs pages:view. */
export default function CompanyPagesPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CompanyPageList />
    </Suspense>
  );
}

async function CompanyPageList() {
  const user = await requirePermission("pages:view");
  const pages = await listFixedPagesAdmin(user);

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Company &amp; legal</h1>
      <p className="mt-2 max-w-2xl text-moss">The pages the footer links to. Their text and search engine details can be edited; they can&apos;t be unpublished, moved or deleted.</p>

      <ul className="mt-8 grid gap-3 sm:grid-cols-2">
        {pages.map((p) => (
          <li key={p.id}>
            <Link href={`${ADMIN_PATHS.companyPages}${p.id}/`} className={`${card} group flex items-center justify-between gap-4 p-5 transition-colors hover:border-ink/25`}>
              <span className="min-w-0">
                <span className="block font-medium">{p.title}</span>
                <span className="block font-mono text-[0.8rem] text-moss">{p.path}</span>
                <span className="block text-[0.85rem] text-moss">
                  Saved {formatDateTime(p.updatedAt)}
                  {p.updatedBy ? ` by ${p.updatedBy}` : ""}
                </span>
              </span>
              <ArrowRightIcon className="shrink-0 text-moss transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
            </Link>
          </li>
        ))}
      </ul>
      {pages.length === 0 ? <p className="mt-8 text-moss">Run npm run content:import -- --only pages to load these pages from the JSON files.</p> : null}
    </div>
  );
}
