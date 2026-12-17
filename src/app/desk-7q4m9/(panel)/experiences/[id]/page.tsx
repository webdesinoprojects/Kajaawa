import { linkablePages } from "@/features/links/server/linkable-pages";
import { ContentTypeTag } from "@/features/admin-shell/components/content-type-tag";
import { hotelChoices } from "@/features/hotels/server/hotels.service";
import { attractionChoices } from "@/features/attractions/server/day-attractions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { reviewCountsFor } from "@/features/reviews/server/reviews.service";
import { ExperienceEditor } from "@/features/experiences/components/editor/experience-editor";
import { experienceOptions, getExperienceAdmin } from "@/features/experiences/server/experiences.service";
import { hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";
import { getLabels, getThemeLists } from "@/features/settings/server/settings.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";

export const metadata: Metadata = { title: "Edit experience" };

/** <ADMIN_BASE>/experiences/:id/: edit every part of an experience; publish or unpublish. Needs experiences:view (edit to change). */
export default function ExperiencePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ExperienceView params={params} />
    </Suspense>
  );
}

async function ExperienceView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("experiences:view");
  const { id } = await params;
  const [record, options] = await Promise.all([
    getExperienceAdmin(user, id).catch((error: unknown) => {
      if (error instanceof ApiError && error.statusCode === 404) notFound();
      throw error;
    }),
    experienceOptions(user),
  ]);

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.experiences} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Experiences
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.experience.title || record.slug}</h1>
          <ContentTypeTag kind="experience" />
        </div>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      {/* The editor keeps its own state after a save (it gets the saved record back), so it isn't remounted. */}
      <ExperienceEditor
        key={record.id}
        initial={record}
        canEdit={hasPermission(user, "experiences:edit")}
        reviews={{ counts: await reviewCountsFor("experience", record.slug), canOpen: hasPermission(user, "reviews:view") }}
        otherExperiences={options.filter((o) => o.slug !== record.slug)}
        labels={await getLabels()}
        destinations={await destinationChoices()}
        themes={await getThemeLists()}
        hotels={await hotelChoices()} attractions={await attractionChoices()}
        linkPages={await linkablePages()}
      />

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="experience" id={record.id} />
      </div>
    </div>
  );
}
