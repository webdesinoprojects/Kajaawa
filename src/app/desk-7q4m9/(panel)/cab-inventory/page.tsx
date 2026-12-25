import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { requirePermission } from "@/features/auth/server/guards";
import { CityBar } from "@/features/cab-booking/components/admin/city-bar";
import { CityStockEditor } from "@/features/cab-booking/components/admin/city-stock";
import { InventoryHeading } from "@/features/cab-booking/components/admin/inventory-frame";
import { getCityStock } from "@/features/cab-booking/server/cab-inventory.service";
import { INVENTORY_DAYS } from "@/features/cab-booking/cab-inventory.types";
import { shiftIsoDate } from "@/ui/business-date";

export const metadata: Metadata = { title: "Cab inventory" };

const PATH = ADMIN_PATHS.cabInventory;

/**
 * <ADMIN_BASE>/cab-inventory/?city=<id>&from=YYYY-MM-DD&step=1|2|3: the cities, and one city's
 * three steps (cabs, extra charges, special dates; 25 Dec 2026). Needs cab_inventory:view (edit to change).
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
  const href = (city: string, from?: string) => `${PATH}?city=${city}${from && from !== data.today ? `&from=${from}` : ""}&step=3`;
  const step = params.step === "2" ? 2 : params.step === "3" ? 3 : 1;

  return (
    <div className="mx-auto max-w-6xl">
      <InventoryHeading />

      {data.noCity.length ? (
        <div role="status" className="mb-5 rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.9rem]">
          <p className="font-semibold">Trips with no city</p>
          <p className="mt-1 text-moss">
            Trips starting at {data.noCity.join(", ")} only show “Send query”: none of the cities below is in that name. Add the city below.
          </p>
        </div>
      ) : null}

      <CityBar key={data.city?.id ?? "none"} cities={data.cities} current={data.city} canEdit={data.canEdit} from={data.from !== data.today ? data.from : undefined} />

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
              <input type="hidden" name="step" value="3" />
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
