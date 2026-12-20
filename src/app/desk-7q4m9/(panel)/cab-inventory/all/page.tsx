import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { requirePermission } from "@/features/auth/server/guards";
import { AllStock } from "@/features/cab-booking/components/admin/all-stock";
import { InventoryHeading } from "@/features/cab-booking/components/admin/inventory-frame";
import { getStockDay } from "@/features/cab-booking/server/cab-inventory.service";
import { shiftIsoDate } from "@/ui/business-date";

export const metadata: Metadata = { title: "All cab stock" };

const PATH = `${ADMIN_PATHS.cabInventory}all/`;

/** <ADMIN_BASE>/cab-inventory/all/?date=YYYY-MM-DD: every trip's cabs, booked and free on one day. Needs cab_inventory:view. */
export default function AllStockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <View searchParams={searchParams} />
    </Suspense>
  );
}

async function View({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("cab_inventory:view");
  const params = await searchParams;
  const data = await getStockDay(user, { date: typeof params.date === "string" ? params.date : undefined });
  const long = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${data.date}T00:00:00Z`));
  const day = (iso: string) => `${PATH}?date=${iso}`;
  return (
    <div className="mx-auto max-w-6xl">
      <InventoryHeading current="all" />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link href={day(shiftIsoDate(data.date, { days: -1 }))} className={secondaryButton} aria-label="Day before">
          ←
        </Link>
        {/* A plain GET form: works without script, and the date stays in the address. */}
        <form action={PATH} className="flex items-center gap-2">
          <label htmlFor="stock-date" className="sr-only">
            Day
          </label>
          <input id="stock-date" type="date" name="date" defaultValue={data.date} className={`${inputClass()} h-11! w-auto! px-3!`} />
          <button type="submit" className={secondaryButton}>
            Show
          </button>
        </form>
        <Link href={day(shiftIsoDate(data.date, { days: 1 }))} className={secondaryButton} aria-label="Day after">
          →
        </Link>
        {data.date !== data.today ? (
          <Link href={PATH} className="ml-1 text-[0.9rem] text-river underline-offset-4 hover:underline">
            Back to today
          </Link>
        ) : null}
      </div>
      <h2 className="mb-4 font-display text-[1.4rem] font-semibold tracking-[-0.02em]">
        {long}
        {data.date === data.today ? <span className="ml-2 rounded-full bg-river px-2.5 py-0.5 align-middle text-[0.75rem] font-medium text-cloud">Today</span> : null}
      </h2>
      <AllStock key={data.date} data={data} />
    </div>
  );
}
