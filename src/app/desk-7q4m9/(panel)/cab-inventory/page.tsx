import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { requirePermission } from "@/features/auth/server/guards";
import { CityStockEditor } from "@/features/cab-booking/components/admin/city-stock";
import { InventoryHeading } from "@/features/cab-booking/components/admin/inventory-frame";
import { getCityStock } from "@/features/cab-booking/server/cab-inventory.service";
import { INVENTORY_DAYS } from "@/features/cab-booking/cab-inventory.types";
import { shiftIsoDate } from "@/ui/business-date";

export const metadata: Metadata = { title: "Cab inventory" };

const PATH = ADMIN_PATHS.cabInventory;

/**
 * <ADMIN_BASE>/cab-inventory/?city=<id>&from=YYYY-MM-DD: one stock city's cabs over 14 days
 * (stock by city and date, 21 Dec 2026). Needs cab_inventory:view (edit to change).
 */
export default function CabInventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <View searchParams={searchParams} />
    </Suspense>
  );
}

async function View({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("cab_inventory:view");
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const data = await getCityStock(user, { city: one(params.city), from: one(params.from) });
  const href = (city: string, from?: string) => `${PATH}?city=${city}${from && from !== data.today ? `&from=${from}` : ""}`;
  const states = [...new Set(data.cities.map((c) => c.state))];

  return (
    <div className="mx-auto max-w-6xl">
      <InventoryHeading />

      {data.noCity.length ? (
        <div role="status" className="mb-5 rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.9rem]">
          <p className="font-semibold">Pickup points with no stock city</p>
          <p className="mt-1 text-moss">
            Trips starting here show “Sold out”: {data.noCity.join(", ")}. Tick them under a city in{" "}
            <Link href={`${ADMIN_PATHS.cabFares}areas/`} className="text-river underline underline-offset-4">
              Cab fares → Service areas
            </Link>
            .
          </p>
        </div>
      ) : null}

      {data.city ? (
        <>
          <nav aria-label="Stock cities" className="mb-5 flex flex-col gap-2">
            {states.map((state) => (
              <div key={state} className="flex flex-wrap items-center gap-2">
                <span className="w-24 shrink-0 text-[0.82rem] text-moss">{state}</span>
                {data.cities
                  .filter((c) => c.state === state)
                  .map((c) => (
                    <Link
                      key={c.id}
                      href={href(c.id, data.from)}
                      aria-current={c.id === data.city!.id ? "page" : undefined}
                      className={`rounded-full border px-3.5 py-1.5 text-[0.9rem] transition-colors ${c.id === data.city!.id ? "border-river bg-river text-cloud" : "border-ink/15 bg-white text-ink hover:border-ink/35"}`}
                    >
                      {c.name}
                    </Link>
                  ))}
              </div>
            ))}
          </nav>

          <div className="mb-5 flex flex-wrap items-center gap-2">
            <Link href={href(data.city.id, shiftIsoDate(data.from, { days: -INVENTORY_DAYS }))} className={secondaryButton}>
              ← Earlier
            </Link>
            {/* A plain GET form: works without script, and the date stays in the address. */}
            <form action={PATH} className="flex items-center gap-2">
              <input type="hidden" name="city" value={data.city.id} />
              <label htmlFor="inv-from" className="sr-only">
                First day shown
              </label>
              <input id="inv-from" type="date" name="from" defaultValue={data.from} className={`${inputClass()} h-11! w-auto! px-3!`} />
              <button type="submit" className={secondaryButton}>
                Show
              </button>
            </form>
            <Link href={href(data.city.id, shiftIsoDate(data.from, { days: INVENTORY_DAYS }))} className={secondaryButton}>
              Later →
            </Link>
            {data.from !== data.today ? (
              <Link href={href(data.city.id)} className="px-2 text-[0.9rem] text-river underline-offset-4 hover:underline">
                Back to today
              </Link>
            ) : null}
          </div>

          <CityStockEditor key={`${data.city.id}|${data.from}`} data={data} />
        </>
      ) : (
        <div className="rounded-2xl border border-ink/10 bg-white p-6">
          <p className="font-medium">No stock cities yet.</p>
          <p className="mt-1 text-moss">
            Add them in{" "}
            <Link href={`${ADMIN_PATHS.cabFares}areas/`} className="text-river underline underline-offset-4">
              Cab fares → Service areas
            </Link>
            : open a state, add a city and tick its pickup points.
          </p>
        </div>
      )}
    </div>
  );
}
