import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { FARE_KINDS, type FareItems, type FareKind } from "@/features/cab-booking/cab-fares-admin.schema";
import type { AdminFare } from "@/features/cab-booking/cab-fares-admin.types";
import { FareHeading } from "@/features/cab-booking/components/admin/fare-frame";
import { listFares, pickupsWithoutCity } from "@/features/cab-booking/server/cab-fares-admin.service";
import { formatInr } from "@/features/experiences/format";
import { hasPermission } from "@/server/auth/permissions";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Cab fares" };

type Summary = { title: string; detail: string; price?: string; hidden?: boolean };

const from = (values: (number | null | undefined)[]) => {
  const priced = values.filter((v): v is number => !!v);
  return priced.length ? `from ${formatInr(Math.min(...priced))}` : "no price";
};

const LISTS: { [K in FareKind]: { add: string; empty: string; summary: (item: FareItems[K]) => Summary } } = {
  routes: {
    add: "Add route",
    empty: "No outstation routes yet.",
    summary: (r) => ({ title: `${r.from} → ${r.to}`, detail: `${r.distanceKm} km${r.duration ? ` · ${r.duration}` : ""} · ${r.fares.length} cabs`, price: from(r.fares.map((f) => f.oneWay)) }),
  },
  transfers: {
    add: "Add transfer",
    empty: "No airport transfers yet.",
    summary: (t) => ({ title: `${t.airport} ⇄ ${t.area}`, detail: `${t.distanceKm} km${t.duration ? ` · ${t.duration}` : ""} · ${t.fares.length} cabs`, price: from(t.fares.flatMap((f) => [f.pickup, f.drop])) }),
  },
  hourly: {
    add: "Add package",
    empty: "No hourly packages yet.",
    summary: (h) => ({ title: `${h.hours} hrs / ${h.km} km`, detail: `${h.fares.length} cabs`, price: from(h.fares.map((f) => f.fare)) }),
  },
  vehicles: {
    add: "Add cab type",
    empty: "No cab types yet.",
    summary: (v) => ({ title: v.name, detail: `${v.category} · ${v.seats} seats${v.ac ? " · AC" : ""} · ₹${v.extraKm}/extra km`, hidden: !v.active }),
  },
  areas: {
    add: "Add area",
    empty: "No service areas yet.",
    summary: (a) => ({
      title: a.name,
      detail: `${a.cities.join(", ")}${a.stockCities.length ? ` · stock cities: ${a.stockCities.map((c) => c.name).join(", ")}` : " · no stock cities yet"}`,
      price: `${a.cities.length} place${a.cities.length === 1 ? "" : "s"}`,
    }),
  },
};

const isKind = (v: string): v is FareKind => (FARE_KINDS as readonly string[]).includes(v);

/** <ADMIN_BASE>/cab-fares/:kind/: one list of fares. Needs cab_fares:view. */
export default function FareListPage({ params }: { params: Promise<{ kind: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <FareList params={params} />
    </Suspense>
  );
}

async function FareList({ params }: { params: Promise<{ kind: string }> }) {
  const user = await requirePermission("cab_fares:view");
  const { kind } = await params;
  if (!isKind(kind)) notFound();
  const [items, noCity] = await Promise.all([
    listFares(user, kind) as Promise<AdminFare<FareItems["routes"]>[]>,
    kind === "areas" ? pickupsWithoutCity(user) : Promise.resolve([]),
  ]);
  const { add, empty, summary } = LISTS[kind] as unknown as (typeof LISTS)["routes"];
  const base = `${ADMIN_PATHS.cabFares}${kind}/`;

  return (
    <div className="mx-auto max-w-6xl">
      <FareHeading
        current={kind}
        action={
          hasPermission(user, "cab_fares:edit") ? (
            <Link href={`${base}new/`} className={primaryButton}>
              <PlusIcon /> {add}
            </Link>
          ) : null
        }
      />
      {noCity.length ? (
        <div role="status" className="mb-4 rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.9rem]">
          <p className="font-semibold">Trips with no city</p>
          <p className="mt-1 text-moss">Trips starting at {noCity.join(", ")} show “Sold out”: no stock city&apos;s name is in that name. Add the city under its state.</p>
        </div>
      ) : null}
      {items.length ? (
        <ul className="divide-y divide-ink/10 overflow-clip rounded-2xl border border-ink/10 bg-white">
          {items.map((record) => {
            const s = summary(record.item);
            return (
              <li key={record.id} className="relative flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-fog/50 md:flex-row md:items-center md:gap-4">
                <div className="min-w-0 md:flex-1">
                  <Link href={`${base}${record.id}/`} className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin">
                    {s.title}
                  </Link>
                  {s.hidden ? <span className="ml-2 rounded-md bg-fog px-2 py-0.5 text-[0.75rem] text-moss">Hidden</span> : null}
                  <p className="text-[0.85rem] text-moss">{s.detail}</p>
                </div>
                {s.price ? <span className="shrink-0 font-mono text-[0.92rem] tabular-nums">{s.price}</span> : null}
                <span className="shrink-0 text-[0.82rem] text-moss md:w-48 md:text-right">
                  {formatDateTime(record.updatedAt)}
                  {record.updatedBy ? ` · ${record.updatedBy}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyList title="Nothing here" text={empty} />
      )}
    </div>
  );
}
