"use client";

/**
 * The places a page's Cabs search form opens with (Admin → Pages, taxi pages; Admin → Cab pages),
 * picked from Cab inventory (client request, 26 Dec 2026) so they always match Cab fares, with a
 * warning when that trip has no fare. Edits the form's `bookingBox`.
 */
import { SearchPick, useEditor } from "@/features/admin-shell/components/form-kit";
import type { BoxPlaces } from "../../cab-inventory.types";
import { norm } from "../../rules";

type Box = { tab: string; dir?: string; from?: string; to?: string; city?: string };

export function BoxPlaceFields({ places }: { places: BoxPlaces }) {
  const box = (useEditor().data as { bookingBox?: Box | null }).bookingBox;
  if (!box) return null;
  const field = (name: "from" | "to" | "city", label: string, options: BoxPlaces["places"], hint?: string) => (
    <SearchPick key={`${name}-${box.tab}-${box.dir ?? ""}`} path={["bookingBox", name]} unset label={label} options={options} placeholder="Search, e.g. “shi” for Shillong" emptyText="Empty: the visitor chooses." hint={hint} />
  );
  if (box.tab === "hourly") {
    return (
      <>
        {field("city", "City filled in", places.cities)}
        <NoFare show={Boolean(box.city) && !places.fares.hourly.some((c) => norm(c) === norm(box.city!))} text={`${box.city} has no hourly packages in Cab fares → Hourly.`} />
      </>
    );
  }
  if (box.tab !== "airport" && box.tab !== "outstation") return null;
  const airport = box.tab === "airport";
  const drop = box.dir === "to";
  const list = airport ? (drop ? places.fares.drops : places.fares.pickups) : places.fares.routes;
  const priced = list.some(([from, to]) => norm(from) === norm(box.from ?? "") && norm(to) === norm(box.to ?? ""));
  return (
    <>
      {field("from", airport && !drop ? "Pickup filled in (airport)" : "Pickup filled in", airport && !drop ? places.airports : places.places)}
      {field("to", airport && drop ? "Drop filled in (airport)" : "Drop filled in", airport && drop ? places.airports : places.places, "Both lists come from Cab inventory. Add a missing place there.")}
      <NoFare show={Boolean(box.from && box.to) && !priced} text={`${box.from} to ${box.to} has no price in Cab fares → ${airport ? "Airport" : "Routes"}.`} />
    </>
  );
}

function NoFare({ show, text }: { show: boolean; text: string }) {
  if (!show) return null;
  return (
    <p role="status" className="rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.88rem] sm:col-span-2">
      <span className="font-semibold">No price for this yet.</span> {text} Until it has one, visitors who search it are asked to send a query, and no cab prices show for it.
    </p>
  );
}
