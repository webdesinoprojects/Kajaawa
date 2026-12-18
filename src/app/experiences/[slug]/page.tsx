import { notFound, permanentRedirect } from "next/navigation";
import { experiencePath } from "@/content/experiences/slugs";
import { getExperience, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { getTour, listLiveTourSlugs } from "@/features/tours/server/tours.service";

/**
 * Experiences and tours share one design and one address style (client decision,
 * 10 Dec 2026). The old /experiences/<slug>/ address redirects to /tours/<slug>/: an experience
 * is a tour since 18 Dec 2026 (one tour list); one not moved yet is still found in its own table.
 */

/**
 * The redirect depends only on the address (`params`), so it waits for its answer instead
 * of a loading shell. Without this, `next build` stops: "uncached or runtime data during
 * prerendering" (Cache Components).
 */
export const instant = false;

/**
 * Every published tour's redirect is built ahead (experiences are tours since 18 Dec 2026), and
 * any experience not moved yet; later ones are answered on first visit. Never empty: Next refuses
 * an empty list with Cache Components, which would stop the build.
 */
export async function generateStaticParams() {
  const [tours, experiences] = await Promise.all([listLiveTourSlugs(), listLiveExperienceSlugs()]);
  return [...new Set([...tours, ...experiences])].map((slug) => ({ slug }));
}

export default async function ExperienceRedirect({ params }: PageProps<"/experiences/[slug]">) {
  const slug = (await params).slug;
  const found = (await getTour(slug)) ?? (await getExperience(slug));
  if (!found) notFound();
  permanentRedirect(experiencePath(found.slug));
}
