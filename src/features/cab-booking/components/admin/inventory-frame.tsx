import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";

/** Admin → Cab inventory's tabs (20 Dec 2026). */
export const INVENTORY_TABS = [
  { id: "set", label: "Set stock", href: ADMIN_PATHS.cabInventory },
  { id: "all", label: "All stock", href: `${ADMIN_PATHS.cabInventory}all/` },
] as const;
export type InventoryTab = (typeof INVENTORY_TABS)[number]["id"];

export function InventoryHeading({ current }: { current: InventoryTab }) {
  return (
    <>
      <div>
        <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Cab inventory</h1>
        <p className="mt-2 max-w-3xl text-moss">
          How many cabs each trip has. Every route one way and round trip, each airport direction, each taxi package and each hourly city has its own numbers, the same every day. Each booking takes one cab for every day of its trip; at 0 the website shows Sold out.
        </p>
      </div>
      <nav aria-label="Cab inventory sections" className="-mx-1 mt-6 mb-6 flex gap-1 overflow-x-auto scrollbar-none px-1">
        {INVENTORY_TABS.map((t) => (
          <Link
            key={t.id}
            href={t.href}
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
