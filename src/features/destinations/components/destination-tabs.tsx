/**
 * The destination's five ways in: Overview, Tours, Experiences, Attractions, Cabs.
 * Each is its own page under the destination. One with nothing in it has no tab (client
 * request, 26 Dec 2026); with none filled there is no bar at all. Two looks:
 *  - "glass": a frosted bar over the overview's hero photo;
 *  - "line": underlined tabs in the header of the section pages.
 */
import Link from "next/link";
import { KeepActiveInView } from "./keep-active-in-view";
import type { Destination } from "@/content/destinations/schema";
import { destinationPath, destinationSectionPath, liveDestinationSections, type DestinationSection } from "@/content/destinations/slugs";

export type DestinationTab = "overview" | "tours" | "experiences" | "attractions" | "cabs";

/** Counts for the tabs, from the destination's data. */
export function tabCounts(destination: Destination): Partial<Record<DestinationTab, number>> {
  return {
    tours: destination.listings.length,
    experiences: destination.outings.length,
    attractions: destination.attractions.length,
    cabs: destination.cabs.length,
  };
}

export function DestinationTabs({
  slug,
  current,
  counts,
  open,
  variant,
}: {
  slug: string;
  /** The page this is (none on pages outside the five, e.g. reviews). */
  current?: DestinationTab;
  counts: Partial<Record<DestinationTab, number>>;
  /** The destination's pages with something in them (`openSections`). */
  open: readonly DestinationSection[];
  /** "float": the glass bar's sticky copy, on the frosted white strip under the header. */
  variant: "glass" | "float" | "line";
}) {
  const section = (s: DestinationSection) => (liveDestinationSections.includes(s) ? destinationSectionPath(slug, s) : null);
  const all: { id: DestinationTab; label: string; href: string | null }[] = [
    { id: "overview", label: "Overview", href: destinationPath(slug) },
    { id: "tours", label: "Tours", href: section("tours") },
    { id: "experiences", label: "Experiences", href: section("experiences") },
    { id: "attractions", label: "Attractions", href: section("attractions") },
    { id: "cabs", label: "Cabs", href: section("cabs") },
  ];
  // The page being looked at always keeps its tab (an empty one only shows in the admin's preview).
  const tabs = all.filter((t) => t.id === "overview" || t.id === current || open.includes(t.id));
  if (tabs.length < 2) return null;

  if (variant === "glass" || variant === "float") {
    return (
      <nav aria-label="Explore this destination" className="w-full max-w-full">
        <KeepActiveInView />
        <ul className={`scrollbar-none mx-auto flex w-max max-w-full gap-1 overflow-x-auto rounded-full border p-1.5 backdrop-blur-md ${
            variant === "float" ? "border-transparent p-1" : "border-fog/25 bg-river-deep/30"
          }`}>
          {tabs.map((t) => {
            const on = t.id === current;
            return (
              <li key={t.id} className="shrink-0" data-active={on || undefined}>
                <TabLink
                  href={t.href}
                  on={on}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 font-display text-[0.92rem] font-semibold transition-colors md:px-6 md:py-3 md:text-[1rem] ${
                    variant === "float"
                      ? on
                        ? "bg-ink text-fog"
                        : t.href
                          ? "text-ink/80 hover:bg-ink/8 hover:text-ink"
                          : "cursor-default text-ink/80"
                      : on
                        ? "bg-fog text-ink"
                        : t.href
                          ? "text-fog hover:bg-fog/15"
                          : "cursor-default text-fog"
                  }`}
                >
                  {t.label}
                  {counts[t.id] ? <span className={`font-mono text-[0.72rem] tabular-nums ${on ? (variant === "float" ? "text-fog/60" : "text-moss") : variant === "float" ? "text-moss" : "text-fog/60"}`}>{counts[t.id]}</span> : null}
                </TabLink>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Explore this destination">
      <KeepActiveInView />
      <ul className="scrollbar-none -mx-(--gutter-x) flex gap-7 overflow-x-auto border-b border-ink/12 px-(--gutter-x) md:mx-0 md:gap-9 md:px-0">
        {tabs.map((t) => {
          const on = t.id === current;
          return (
            <li key={t.id} className="shrink-0" data-active={on || undefined}>
              <TabLink
                href={t.href}
                on={on}
                className={`relative inline-flex items-center gap-2 pt-1 pb-3.5 font-display text-[0.98rem] font-semibold transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-[3px] after:rounded-full after:transition-colors ${
                  on ? "text-ink after:bg-mandarin" : t.href ? "text-moss after:bg-transparent hover:text-ink" : "cursor-default text-moss after:bg-transparent"
                }`}
              >
                {t.label}
                {counts[t.id] ? <span className="font-mono text-[0.72rem] text-moss tabular-nums">{counts[t.id]}</span> : null}
              </TabLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** A tab: a link when its page is open, otherwise the same label as plain (unclickable) text. */
function TabLink({ href, on, className, children }: { href: string | null; on: boolean; className: string; children: React.ReactNode }) {
  if (!href) {
    return (
      <span aria-disabled="true" className={className}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} aria-current={on ? "page" : undefined} className={className}>
      {children}
    </Link>
  );
}
