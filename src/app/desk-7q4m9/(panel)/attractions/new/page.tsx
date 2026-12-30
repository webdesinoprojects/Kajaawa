import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { AttractionEditor } from "@/features/attractions/components/attraction-editor";
import { requirePermission } from "@/features/auth/server/guards";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add attraction" };

/** <ADMIN_BASE>/attractions/new/: add an attraction. It starts as a draft. Needs destinations:edit. */
export default function NewAttractionPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewAttraction />
    </Suspense>
  );
}

async function NewAttraction() {
  await requirePermission("destinations:edit_own");
  const [destinations, labels, themes] = await Promise.all([destinationChoices(), getLabels(), getThemeLists()]);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.attractions} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Attractions
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add attraction</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. Publish it from its page when it&apos;s ready.</p>
      </div>
      <AttractionEditor linkPages={await linkablePages()} initial={null} canEdit destinations={destinations} labels={labels} themes={themes.attractions} visitors={[]} />
    </div>
  );
}
