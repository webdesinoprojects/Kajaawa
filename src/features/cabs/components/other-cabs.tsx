/**
 * "Other cab services in <destination>" at the bottom of every cab page (client decisions, 17 Dec
 * 2026): the other published cab pages that tick the same destination(s) as this one, as linked
 * cards with the starting price, in the order arranged on the destination's Cabs tab. It replaced
 * the typed "Our other cab services" lists and the city-based "Other taxi services from …". A
 * page that ticks no destination, or whose destination has no other cab, shows nothing.
 */
import Link from "next/link";
import { getDestination, getHubCabs } from "@/features/destinations/server/destinations.service";
import { formatInr } from "@/features/experiences/format";
import { ArrowUpRightIcon, CarIcon } from "@/ui/icons";

export async function OtherCabs({ slug, destinations }: { slug: string; destinations: readonly string[] }) {
  const found = (await Promise.all(destinations.map((d) => getDestination(d)))).filter((d) => d !== null);
  if (!found.length) return null;
  const seen = new Set([slug]);
  const cabs = (await Promise.all(found.map((d) => getHubCabs(d)))).flat().filter((c) => !seen.has(c.slug) && seen.add(c.slug));
  if (!cabs.length) return null;
  const where = found.map((d) => d.name).join(" and ");

  return (
    <div className="pb-10 md:pb-14">
      <section aria-labelledby="other-cabs-title" className="mx-2 rounded-2xl bg-river-deep py-10 text-fog md:mx-4 md:py-12">
        <div className="wrap flex flex-col gap-8">
          <h2 id="other-cabs-title" className="font-display text-title font-bold tracking-[-0.03em]">
            Other cab services in {where}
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
