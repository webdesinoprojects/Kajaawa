import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { requirePermission } from "@/features/auth/server/guards";
import { CityBar } from "@/features/cab-booking/components/admin/city-bar";
import { CityPlaces } from "@/features/cab-booking/components/admin/city-places";
import { CityStockEditor } from "@/features/cab-booking/components/admin/city-stock";
import { InventoryHeading } from "@/features/cab-booking/components/admin/inventory-frame";
import { RunningOutNotice } from "@/features/cab-booking/components/admin/running-out";
import { cabsRunningOut } from "@/features/cab-booking/server/cab-dates.service";
import { getCityStock } from "@/features/cab-booking/server/cab-inventory.service";
import { INVENTORY_DAYS } from "@/features/cab-booking/cab-inventory.types";
import { shiftIsoDate } from "@/ui/business-date";

export const metadata: Metadata = { title: "Cab inventory" };

const PATH = ADMIN_PATHS.cabInventory;

/**
 * <ADMIN_BASE>/cab-inventory/?city=<id>&from=YYYY-MM-DD&step=1|2: the cities, and one city's
 * two steps (cabs by date, extra charges). Needs cab_inventory:view (edit to change).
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
  const [data, runningOut] = await Promise.all([getCityStock(user, { city: one(params.city), from: one(params.from) }), cabsRunningOut(user)]);
  const href = (city: string, from?: string) => `${PATH}?city=${city}${from && from !== data.today ? `&from=${from}` : ""}`;
  const step = params.step === "2" ? 2 : 1;

  return (
    <div className="mx-auto max-w-6xl">
      <InventoryHeading />
      <RunningOutNotice data={runningOut} className="mb-5" />

      {data.noCity.length ? (
        <div role="status" className="mb-5 rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.9rem]">
          <p className="font-semibold">Trips with no city</p>
          <p className="mt-1 text-moss">
            Trips starting at {data.noCity.join(", ")} only show “Send query”: they are not in the list below. Add each as a city, or as a location of its city.
          </p>
        </div>
      ) : null}

      <CityBar key={data.city?.id ?? "none"} cities={data.cities} current={data.city} canEdit={data.canEdit} from={data.from !== data.today ? data.from : undefined} />

      {data.city ? <CityPlaces key={`places-${data.city.id}`} city={data.city} places={data.places} canEdit={data.canEdit} /> : null}

      {data.city ? (
        <CityStockEditor
          key={`${data.city.id}|${data.from}`}
          data={data}
          step={step}
          nav={
          <div className="flex flex-wrap items-center gap-2">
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
          }
        />
      ) : null}
    </div>
  );
}
