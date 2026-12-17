import { linkablePages } from "@/features/links/server/linkable-pages";
import type { Metadata } from "next";
import { hotelChoices } from "@/features/hotels/server/hotels.service";
import { attractionChoices } from "@/features/attractions/server/day-attractions";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { ExperienceEditor } from "@/features/experiences/components/editor/experience-editor";
import { experienceOptions } from "@/features/experiences/server/experiences.service";
import { ArrowLeftIcon } from "@/ui/icons";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";

export const metadata: Metadata = { title: "Add experience" };

/** <ADMIN_BASE>/experiences/new/: add an experience. It starts as a draft. Needs experiences:edit. */
export default function NewExperiencePage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewExperience />
    </Suspense>
  );
}

async function NewExperience() {
  const user = await requirePermission("experiences:edit");
  const options = await experienceOptions(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.experiences} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Experiences
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add experience</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. Publish it from its page when it&apos;s ready.</p>
      </div>
      <ExperienceEditor initial={null} canEdit otherExperiences={options} labels={await getLabels()} destinations={await destinationChoices()} themes={await getThemeLists()} hotels={await hotelChoices()} attractions={await attractionChoices()} linkPages={await linkablePages()} reviews={{ counts: null, canOpen: false }} />
    </div>
  );
}
