import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";

/** The tabs over the Cab fares screens. Server component. */
export const FARE_TABS = [
  { id: "routes", label: "Routes" },
  { id: "transfers", label: "Airport" },
  { id: "hourly", label: "Hourly" },
  { id: "vehicles", label: "Cab types" },
  { id: "areas", label: "Areas and stock" },
  { id: "availability", label: "Availability" },
  { id: "settings", label: "Settings" },
  { id: "terms", label: "Terms" },
] as const;
export type FareTab = (typeof FARE_TABS)[number]["id"];

export function FareHeading({ current, action }: { current: FareTab; action?: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Cab fares</h1>
          <p className="mt-2 text-moss">The prices, cabs and rules behind the booking box and the cab search. Changes show on the website at once.</p>
        </div>
        {action}
      </div>
      <nav aria-label="Cab fare sections" className="-mx-1 mt-6 mb-6 flex gap-1 overflow-x-auto scrollbar-none px-1">
        {FARE_TABS.map((t) => (
          <Link
            key={t.id}
            href={`${ADMIN_PATHS.cabFares}${t.id}/`}
            aria-current={t.id === current ? "page" : undefined}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-[0.92rem] transition-colors ${t.id === current ? "bg-river font-medium text-cloud" : "text-moss hover:bg-ink/5 hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
