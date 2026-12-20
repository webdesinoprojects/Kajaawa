import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { InventoryHeading } from "@/features/cab-booking/components/admin/inventory-frame";
import { SetStock } from "@/features/cab-booking/components/admin/set-stock";
import { listInventory } from "@/features/cab-booking/server/cab-inventory.service";

export const metadata: Metadata = { title: "Cab inventory" };

/** <ADMIN_BASE>/cab-inventory/(?open=<pool>): Set stock, every trip's cab counts (20 Dec 2026). Needs cab_inventory:view (edit to change). */
export default function CabInventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <View searchParams={searchParams} />
    </Suspense>
  );
}

async function View({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("cab_inventory:view");
  const open = (await searchParams).open;
  const { trips, canEdit } = await listInventory(user);
  return (
    <div className="mx-auto max-w-6xl">
      <InventoryHeading current="set" />
      <SetStock initial={trips} canEdit={canEdit} initialOpen={typeof open === "string" ? open : undefined} />
    </div>
  );
}
