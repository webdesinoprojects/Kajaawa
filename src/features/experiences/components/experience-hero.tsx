import { isServedPath } from "@/content/served-paths";
import type { Experience } from "@/content/experiences/schema";
import { PinIcon } from "@/ui/icons";
import { Breadcrumbs } from "@/ui/breadcrumbs";

type Crumb = { label: string; href: string };

/**
 * Opener: breadcrumb, badges, title and place, kept short so the photos and the icon row
 * fit the first screen (client request, 25 Dec 2026): the length is in the icon row and the
 * rating in the Reviews section. The price ticket lives beside the content below (StickyTicket).
 */
/** `badge`: the first of its labels with a badge (Admin → Labels), on the title. */
export function ExperienceHero({ experience, crumbs, badge }: { experience: Experience; crumbs: Crumb[]; badge?: string }) {
  const { location, categories } = experience;
  // Location hubs are not built yet; only link them once they exist.
  const locationHref = location.href && isServedPath(location.href) ? location.href : null;

  return (
    <section aria-labelledby="experience-title" className="shrink-0 pt-[calc(var(--header-h)+0.5rem)]">
      <div className="wrap grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-8">
        <div className="flex min-w-0 flex-col gap-2 lg:col-span-10">
          <Breadcrumbs
            trail={crumbs}
            current={experience.title}
            className="hero-fade [--delay:80ms]"
            linkClassName="hover:text-ink"
          />

          {badge || categories.length ? (
            <ul className="hero-fade flex flex-wrap gap-2 [--delay:180ms]">
              {badge ? <li className="rounded-full bg-jade px-3 py-1 label text-river-deep">{badge}</li> : null}
              {categories.map((c) => (
                <li key={c} className="rounded-full border border-ink/15 px-3 py-1 label text-moss">
                  {c}
                </li>
              ))}
            </ul>
          ) : null}

          <h1
            id="experience-title"
            className="hero-line font-display text-[clamp(1.9rem,3.6vw,3.5rem)] leading-[0.98] font-bold tracking-[-0.035em] [font-variation-settings:'opsz'_96]"
          >
            <span>{experience.title}</span>
          </h1>

          {location.name ? (
            <p className="hero-fade flex items-center gap-2 text-[0.95rem] [--delay:420ms]">
              <PinIcon className="text-moss" />
              {locationHref ? (
                <a href={locationHref} className="underline-offset-4 hover:underline">
                  {location.name}, {location.region}
                </a>
              ) : (
                <span>
                  {location.name}, {location.region}
                </span>
              )}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
