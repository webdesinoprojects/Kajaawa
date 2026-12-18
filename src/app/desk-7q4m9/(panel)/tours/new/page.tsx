import type { Metadata } from "next";
import { hotelChoices } from "@/features/hotels/server/hotels.service";
import { attractionChoices } from "@/features/attractions/server/day-attractions";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { TourEditor } from "@/features/tours/components/editor/tour-editor";
import { relatedChoices } from "@/features/experiences/server/related-choices";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { isTourType } from "@/features/tours/tours-admin.schema";
import { ArrowLeftIcon } from "@/ui/icons";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";

export const metadata: Metadata = { title: "Add tour" };

/**
 * <ADMIN_BASE>/tours/new/: add a tour, or with `?type=experience` an experience (one list since
 * 18 Dec 2026; the type sets where it starts showing and its length). It starts as a draft, at the
 * end of the /tours/ list. Needs tours:edit.
 */
export default function NewTourPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewTour searchParams={searchParams} />
    </Suspense>
  );
}

async function NewTour({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("tours:edit");
  const asked = (await searchParams).type;
  const type = isTourType(asked) ? asked : "tour";
  const noun = type === "experience" ? "experience" : "tour";
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.tours} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Tours
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add {noun}</h1>
        <p className="mt-2 mb-6 text-moss">
          It&apos;s saved as a draft at the end of the tour list.{" "}
          {type === "experience" ? "It starts on the Things to do page, a few hours long, paid in full." : "It starts on the Tours page, several days long, with a 30% advance."} Change any of
          these in Settings. Publish it from its page when it&apos;s ready.
        </p>
      </div>
      <TourEditor
        initial={null}
        newType={type}
        canEdit
        relatedChoices={await relatedChoices()}
        labels={await getLabels()}
        destinations={await destinationChoices()}
        themes={await getThemeLists()}
        hotels={await hotelChoices()}
        attractions={await attractionChoices()}
        linkPages={await linkablePages()}
        reviews={{ items: [], canEdit: false, today: "" }}
      />
    </div>
  );
}
