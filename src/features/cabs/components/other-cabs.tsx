/**
 * "Other cab services in <destination>" at the bottom of every cab page (client decisions, 17 Dec
 * 2026): the other published cab pages that tick the same destination(s) as this one, as linked
 * cards with the starting price, in the order arranged on the destination's Cabs tab. It replaced
 * the typed "Our other cab services" lists and the city-based "Other taxi services from …". A
 * page that ticks no destination, or whose destination has no other cab, shows nothing.
 *
 * Since 19 Dec 2026 a page that ticks cab locations shows "More cabs in <location>" instead:
 * the other cab pages of those locations. Without one (or with no other cab there), the
 * destination row as before.
 */
import Link from "next/link";
import type { HubCabCard } from "@/content/destinations/schema";
import { getCabIndexPage } from "@/features/cabs/server/cab-pages.service";
import { liveCabCards } from "@/features/cabs/server/location-cabs";
import { getDestination, getHubCabs } from "@/features/destinations/server/destinations.service";
import { formatInr } from "@/features/experiences/format";
import { ArrowUpRightIcon, CarIcon } from "@/ui/icons";

export async function OtherCabs({ slug, destinations, locations = [] }: { slug: string; destinations: readonly string[]; locations?: readonly string[] }) {
  const found = (await byLocation(slug, locations)) ?? (await byDestination(slug, destinations));
  if (!found) return null;
  const { cabs, where, more } = found;

  return (
    <div className="pb-10 md:pb-14">
      <section aria-labelledby="other-cabs-title" className="mx-2 rounded-2xl bg-river-deep py-10 text-fog md:mx-4 md:py-12">
        <div className="wrap flex flex-col gap-8">
          <h2 id="other-cabs-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {more ? `More cabs in ${where}` : `Other cab services in ${where}`}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cabs.map((c) => (
              <li key={c.slug}>
                <Link href={c.href} className="group flex h-full items-start gap-4 rounded-xl bg-white/[0.06] p-5 transition-colors hover:bg-white/10">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-jade text-[1.1rem] text-river-deep">
                    <CarIcon />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-display text-[1.05rem] font-semibold">{c.title}</span>
                    <span className="text-[0.85rem] text-fog/70">{c.fare ? `from ${formatInr(c.fare)}` : "Ask for the fare"}</span>
                  </span>
                  <ArrowUpRightIcon className="mt-1 shrink-0 text-jade transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

type Found = { cabs: HubCabCard[]; where: string; more: boolean };

/**
 * "More cabs in Shillong" (client decision, 19 Dec 2026): the other published cab pages that
 * tick one of this page's cab locations, title A–Z. Null when the page ticks no location or
 * none of its locations has another cab: then the destination row shows instead.
 */
async function byLocation(slug: string, locations: readonly string[]): Promise<Found | null> {
  if (!locations.length) return null;
  const [index, all] = await Promise.all([getCabIndexPage(), liveCabCards()]);
  const named = (index?.cabLocations ?? []).filter((l) => locations.includes(l.id));
  if (!named.length) return null;
  const ids = new Set(named.map((l) => l.id));
  const cabs = all.filter((c) => c.slug !== slug && c.locations.some((l) => ids.has(l)));
  if (!cabs.length) return null;
  // Only the locations that actually have another cab are named.
  const where = named.filter((l) => cabs.some((c) => c.locations.includes(l.id))).map((l) => l.name);
  return { cabs, where: where.join(" and "), more: true };
}

/** "Other cab services in Meghalaya": the other cab pages of the destination(s) this one ticks (17 Dec 2026). */
async function byDestination(slug: string, destinations: readonly string[]): Promise<Found | null> {
  const found = (await Promise.all(destinations.map((d) => getDestination(d)))).filter((d) => d !== null);
  if (!found.length) return null;
  const seen = new Set([slug]);
  const cabs = (await Promise.all(found.map((d) => getHubCabs(d)))).flat().filter((c) => !seen.has(c.slug) && seen.add(c.slug));
  if (!cabs.length) return null;
  return { cabs, where: found.map((d) => d.name).join(" and "), more: false };
}
