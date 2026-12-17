import type { Metadata } from "next";
import { hotelChoices } from "@/features/hotels/server/hotels.service";
import { attractionChoices } from "@/features/attractions/server/day-attractions";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { TourEditor } from "@/features/tours/components/editor/tour-editor";
import { tourOptions } from "@/features/tours/server/tours.service";
import { ArrowLeftIcon } from "@/ui/icons";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";

export const metadata: Metadata = { title: "Add tour" };

/** <ADMIN_BASE>/tours/new/: add a tour. It starts as a draft, at the end of the /tours/ list. Needs tours:edit. */
export default function NewTourPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewTour />
    </Suspense>
  );
}

async function NewTour() {
  const user = await requirePermission("tours:edit");
  const options = await tourOptions(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.tours} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Tours
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add tour</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. It goes at the end of the tour list. Publish it from its page when it&apos;s ready.</p>
      </div>
      <TourEditor initial={null} canEdit tours={options} labels={await getLabels()} destinations={await destinationChoices()} themes={await getThemeLists()} hotels={await hotelChoices()} attractions={await attractionChoices()} reviews={{ counts: null, canOpen: false }} />
    </div>
  );
}
