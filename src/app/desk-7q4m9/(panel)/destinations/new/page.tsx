import { linkablePages } from "@/features/links/server/linkable-pages";
import { attractionRowChoices } from "@/features/destinations/server/attraction-row-choices";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { blogRowOptions } from "@/features/blog/server/blog-admin.service";
import { DestinationEditor } from "@/features/destinations/components/editor/destination-editor";
import { destinationLinkOptions } from "@/features/destinations/server/destinations.service";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add destination" };

/** <ADMIN_BASE>/destinations/new/: add a destination. It starts as a draft. Needs destinations:edit. */
export default function NewDestinationPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewDestination />
    </Suspense>
  );
}

async function NewDestination() {
  const user = await requirePermission("destinations:edit_own");
  const options = await destinationLinkOptions(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.destinations} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Destinations
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add destination</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. Publish it from its page when it&apos;s ready.</p>
      </div>
      <DestinationEditor initial={null} canEdit tours={options.tours} experiences={options.experiences} cabPages={options.cabPages} labels={options.labels} blogPosts={await blogRowOptions(user)} attractionRecords={[]} linkPages={await linkablePages()} themePages={[]} experienceThemePages={[]} attractionThemePages={[]} rowChoices={await attractionRowChoices()} />
    </div>
  );
}
