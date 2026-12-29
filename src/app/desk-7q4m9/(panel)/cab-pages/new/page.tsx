import { linkablePages } from "@/features/links/server/linkable-pages";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { boxPlaces } from "@/features/cab-booking/server/place-names.service";
import { CabPageEditor } from "@/features/cabs/components/editor/cab-page-editor";
import { cabPageLinkOptions } from "@/features/cabs/server/cab-pages.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import { getThemeLists } from "@/features/settings/server/settings.service";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add cab page" };

/** <ADMIN_BASE>/cab-pages/new/: add a /cars/<slug>/ page. It starts as a draft. Needs cab_pages:edit. */
export default function NewCabPagePage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewCabPage />
    </Suspense>
  );
}

async function NewCabPage() {
  const user = await requirePermission("cab_pages:edit_own");
  const options = await cabPageLinkOptions(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.cabPages} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Cab pages
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add cab page</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. Publish it from its page when it&apos;s ready.</p>
      </div>
      <CabPageEditor linkPages={await linkablePages()} initial={null} canEdit tours={options.tours} cardPrice={null} destinations={await destinationChoices()} cabTypes={(await getThemeLists()).cabs} locations={options.locations} places={await boxPlaces()} route={null} reviews={{ items: [], canAdd: false, canEditAll: false, userId: user.id, today: "" }} />
    </div>
  );
}
