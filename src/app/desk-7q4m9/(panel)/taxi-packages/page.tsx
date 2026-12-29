import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PublishStatusPill } from "@/features/admin-shell/components/content-editor";
import { EmptyList } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { listTaxiPackages } from "@/features/cab-booking/server/taxi-packages-admin.service";
import { formatInr } from "@/features/experiences/format";
import { hasPermission } from "@/server/auth/permissions";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Taxi packages" };

const BASE = ADMIN_PATHS.taxiPackages;

/** <ADMIN_BASE>/taxi-packages/: the sightseeing packages. Needs cab_fares:view. */
export default function TaxiPackagesPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PackageList />
    </Suspense>
  );
}

async function PackageList() {
  const user = await requirePermission("cab_fares:view");
  const items = await listTaxiPackages(user);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Taxi packages</h1>
          <p className="mt-2 text-moss">Sightseeing trips with a private cab, priced per cab. Drafts are not on the website.</p>
        </div>
        {hasPermission(user, "cab_fares:edit_own") ? (
          <Link href={`${BASE}new/`} className={primaryButton}>
            <PlusIcon /> Add package
          </Link>
        ) : null}
      </div>

      <div className="mt-8">
        {items.length ? (
          <ul className="divide-y divide-ink/10 overflow-clip rounded-2xl border border-ink/10 bg-white">
            {items.map((p) => (
              <li key={p.id} className="relative flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-fog/50 md:flex-row md:items-center md:gap-4">
                <div className="min-w-0 md:flex-1">
                  <Link href={`${BASE}${p.id}/`} className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin">
                    {p.package.title}
                  </Link>
                  <p className="font-mono text-[0.8rem] break-all text-moss">/taxi-packages/{p.slug}/</p>
                </div>
                <PublishStatusPill status={p.status} />
                <span className="shrink-0 font-mono text-[0.92rem] tabular-nums md:w-32 md:text-right">
                  {p.package.prices.length ? `from ${formatInr(Math.min(...p.package.prices.map((x) => x.price)))}` : "no price"}
                </span>
                <span className="shrink-0 text-[0.82rem] text-moss md:w-48 md:text-right">
                  {formatDateTime(p.updatedAt)}
                  {p.updatedBy ? ` · ${p.updatedBy}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyList title="No packages yet" text="Add the first sightseeing package." />
        )}
      </div>
    </div>
  );
}
