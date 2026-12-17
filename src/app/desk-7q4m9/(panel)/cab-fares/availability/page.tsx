import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { FareHeading } from "@/features/cab-booking/components/admin/fare-frame";
import { RouteAvailabilityView } from "@/features/cab-booking/components/admin/route-availability-view";
import { getRouteAvailability } from "@/features/cab-booking/server/route-availability.service";

export const metadata: Metadata = { title: "Cab availability" };

/** <ADMIN_BASE>/cab-fares/availability/?destination=<slug>&date=YYYY-MM-DD: free cabs route by route. Needs cab_fares:view. */
export default function AvailabilityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <View searchParams={searchParams} />
    </Suspense>
  );
}

async function View({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("cab_fares:view");
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const data = await getRouteAvailability(user, { destination: one(params.destination), date: one(params.date) });
  return (
    <div className="mx-auto max-w-6xl">
      <FareHeading current="availability" />
      <RouteAvailabilityView data={data} />
    </div>
  );
}
