import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import type { RunningOut } from "../../cab-inventory.types";

const day = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

/**
 * The warning before a cab's filled dates run out (client decision, 26 Dec 2026), on Cab inventory
 * and the Dashboard: one line per city, red once a cab has no cabs today. Nothing when all is fine.
 */
export function RunningOutNotice({ data, className = "" }: { data: RunningOut | null; className?: string }) {
  if (!data?.cabs.length) return null;
  const ended = data.cabs.some((c) => c.ended);
  const cities = [...new Map(data.cabs.map((c) => [c.cityId, c.city])).entries()];
  return (
    <section aria-label="Cabs running out of dates" className={`rounded-xl border p-4 text-[0.92rem] ${ended ? "border-alert/40 bg-alert/8" : "border-[#d9a400]/50 bg-[#fff6d6]"} ${className}`}>
      <p className="font-semibold">{ended ? "Some cabs have no dates filled in any more" : "Cab dates are running out"}</p>
      <p className="mt-1 text-moss">After its last filled date a cab only shows “Send query”. Customers can book up to {data.daysAhead} days ahead, so fill new dates before then.</p>
      <ul className="mt-3 flex flex-col gap-2">
        {cities.map(([id, city]) => (
          <li key={id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-medium">{city}</span>
            <span>
              {data.cabs
                .filter((c) => c.cityId === id)
                .map((c) => `${c.cab.replace(/\s*[/(].*$/, "")} ${c.ended ? "ended" : "until"} ${day(c.last)}`)
                .join(" · ")}
            </span>
            <Link href={`${ADMIN_PATHS.cabInventory}?city=${id}`} className="font-medium text-river underline underline-offset-4">
              Fill {city}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
