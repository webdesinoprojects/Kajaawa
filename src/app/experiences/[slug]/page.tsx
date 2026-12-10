import { notFound, permanentRedirect } from "next/navigation";
import { experiencePath } from "@/content/experiences/slugs";
import { getExperience, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";

/**
 * Experiences and tours share one design and one address style (client decision,
 * 10 Dec 2026). The old /experiences/<slug>/ address redirects to /tours/<slug>/.
 */

/**
 * The redirect depends only on the address (`params`), so it waits for its answer instead
 * of a loading shell. Without this, `next build` stops: "uncached or runtime data during
 * prerendering" (Cache Components).
 */
export const instant = false;

/** Published experiences' redirects are built ahead; later ones are answered on first visit. */
export async function generateStaticParams() {
  return (await listLiveExperienceSlugs()).map((slug) => ({ slug }));
}

export default async function ExperienceRedirect({ params }: PageProps<"/experiences/[slug]">) {
  const experience = await getExperience((await params).slug);
  if (!experience) notFound();
  permanentRedirect(experiencePath(experience.slug));
}
