import { isServedPath } from "@/content/served-paths";
import type { Experience } from "@/content/experiences/schema";
import { ClockIcon, PinIcon } from "@/ui/icons";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { plural } from "../format";
import { RatingStars } from "./rating-stars";

type Crumb = { label: string; href: string };

/**
 * Opener: breadcrumb, badges, title, rating, place and duration. The price
 * ticket lives beside the content below (StickyTicket), not here.
 */
/** `badge`: the first of its labels with a badge (Admin → Labels), on the title. */
export function ExperienceHero({ experience, crumbs, badge }: { experience: Experience; crumbs: Crumb[]; badge?: string }) {
  const { location, rating, duration, categories } = experience;
  // Location hubs are not built yet; only link them once they exist.
  const locationHref = location.href && isServedPath(location.href) ? location.href : null;

  return (
    <section aria-labelledby="experience-title" className="shrink-0 pt-[calc(var(--header-h)+0.75rem)] md:pt-[calc(var(--header-h)+1rem)]">
      <div className="wrap grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-8">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-10">
          <Breadcrumbs
            trail={crumbs}
            current={experience.title}
            className="hero-fade [--delay:80ms]"
            listClassName="flex flex-wrap items-center gap-2 label text-moss"
            linkClassName="hover:text-ink"
            currentClassName="max-w-[28ch] truncate text-ink"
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

          <ul className="hero-fade flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[0.95rem] [--delay:420ms]">
            {rating.count ? (
              <li className="flex items-center gap-2">
                <RatingStars value={rating.average} className="text-[1rem]" />
                <a href="#reviews" className="underline-offset-4 hover:underline">
                  <span className="font-semibold tabular-nums">{rating.average.toFixed(1)}</span>
                  <span className="text-moss"> · {plural(rating.count, "review", "reviews")}</span>
                </a>
              </li>
            ) : null}
            {location.name ? (
            <li className="flex items-center gap-2">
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
            </li>
            ) : null}
            <li className="flex items-center gap-2">
              <ClockIcon className="text-moss" />
              <span>{duration.label}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
