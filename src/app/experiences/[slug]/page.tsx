import { notFound, permanentRedirect } from "next/navigation";
import { experiencePath } from "@/content/experiences/slugs";
import { getExperience } from "@/features/experiences/server/experiences.service";

/**
 * Experiences and tours share one design and one address style (client decision,
 * 10 Dec 2026). The old /experiences/<slug>/ address redirects to /tours/<slug>/.
 */
export default async function ExperienceRedirect({ params }: PageProps<"/experiences/[slug]">) {
  const experience = await getExperience((await params).slug);
  if (!experience) notFound();
  permanentRedirect(experiencePath(experience.slug));
}
