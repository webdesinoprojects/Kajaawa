"use client";

/**
 * The cab booking box: four tabs, each with its own search.
 *  - Outstation: One Way / Round Trip, pickup and drop city, date & time (+ return).
 *  - Sightseeing Taxi: location and duration → the packages page.
 *  - Airport: Pickup from / Drop to Airport (switching swaps From and To),
 *    From, To (an airport's own areas once it is chosen), date & time.
 *  - Hourly: city, pickup date, pickup time, package (hours and km only).
 * Choices are checked here (notice period, 90 days, service hours) and again on
 * the results page on the server, so the rules cannot be skipped.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { BoxConfig } from "../server/fare-engine";
import type { Service } from "@/content/cab-booking/schema";
import { ArrowRightIcon, BinocularsIcon, CarIcon, ClockIcon, DepartIcon, PhoneIcon } from "@/ui/icons";
import { Drawer } from "./drawer";
import { ChoiceField, CityField, useNow, WhenField } from "./fields";
import { defaultPickup, defaultReturn, norm, pickupProblem, returnProblem, serviceHoursMessage, type When } from "../rules";
import { cityOfPlace } from "../stock-pools";
import { packagesHref, searchHref, type CabSearch } from "../search";

export type BoxInitial = {
  tab?: Service;
  trip?: "oneway" | "round";
  from?: string;
  to?: string;
  pickup?: When;
  ret?: When | null;
  dir?: "from" | "to";
  city?: string;
  slab?: string;
  loc?: string;
  days?: number;
};

/** Tab row columns by how many tabs show (written out so Tailwind finds each class). */
const GRID_COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };

/**
 * Phones (client request, 29 Dec 2026): the tabs and the choice buttons stay on one line on any
 * phone. Each is as wide as its words need, and the text shrinks with the row (cqi = 1% of its
 * width), so a narrow phone or one set to large text can't push the words into each other.
 */
const PHONE_ROW = "max-sm:@container max-sm:flex";
const PHONE_FIT = "whitespace-nowrap max-sm:flex-auto max-sm:text-[min(0.8rem,4.7cqi)]";

const TABS: { id: Service; label: string; Icon: typeof CarIcon }[] = [
  { id: "outstation", label: "Outstation", Icon: CarIcon },
  { id: "sightseeing", label: "Sightseeing", Icon: BinocularsIcon },
  { id: "airport", label: "Airport", Icon: DepartIcon },
  { id: "hourly", label: "Hourly", Icon: ClockIcon },
];

export function BookingBox({
  config,
  initial = {},
  inPopup = false,
  stacked = false,
}: {
  config: BoxConfig;
  initial?: BoxInitial;
  /**
   * Inside a popup (Modify search): the search replaces the popup's history entry
   * and the popup stays open until the new page shows (see useBackToClose).
   */
  inPopup?: boolean;
  /** One column (inside a drawer). */
  stacked?: boolean;
}) {
  const router = useRouter();
  const navigate = (href: string) => (inPopup ? router.replace(href) : router.push(href));
  const s = config.settings;
  // A tab with nothing to offer is left out (22 Dec 2026): Sightseeing with no taxi packages,
  // Airport with no transfers, Hourly with no packages. Outstation always stays (a
  // route with no fare ends in "call us for a quote").
  const offered: Record<Service, boolean> = {
    outstation: true,
    sightseeing: config.sightseeing.durations.length > 0,
    airport: config.airport.pairs.length > 0,
    hourly: config.hourly.slabs.length > 0,
  };
  const tabs = TABS.filter((t) => offered[t.id]);
  const [tab, setTab] = useState<Service>(tabs.some((t) => t.id === initial.tab) ? initial.tab! : "outstation");
  const [callOpen, setCallOpen] = useState(false);
  const [msg, setMsg] = useState("");
  // The sticky Outstation / Sightseeing / Airport / Hourly bar under the header was removed
  // everywhere (client request, 21 Dec 2026).

  // Starting date/time: tomorrow at the default hour (as the plugin did), worked
  // out in the browser; until then the fields read "Tomorrow".
  const now = useNow();
  const start = initial.pickup ?? (now ? defaultPickup(s, now) : null);

  // Outstation
  const [trip, setTrip] = useState<"oneway" | "round">(initial.trip ?? "oneway");
  const [from, setFrom] = useState(initial.tab === "outstation" || !initial.tab ? (initial.from ?? "") : "");
  const [to, setTo] = useState(initial.tab === "outstation" || !initial.tab ? (initial.to ?? "") : "");
  const [pickupPick, setPickup] = useState<When | null>(null);
  const [retPick, setRet] = useState<When | null>(initial.ret ?? null);
  const pickup = pickupPick ?? start;
  const ret = retPick ?? (pickup ? defaultReturn(pickup) : null);

  // Airport
  const [dir, setDir] = useState<"from" | "to">(initial.dir ?? "from");
  const [aFrom, setAFrom] = useState(initial.tab === "airport" ? (initial.from ?? "") : "");
  const [aTo, setATo] = useState(initial.tab === "airport" ? (initial.to ?? "") : "");
  const [aPick, setAPickup] = useState<When | null>(null);
  const aPickup = aPick ?? start;

  // Hourly
  const [city, setCity] = useState(initial.city ?? "");
  const [slabPick, setSlab] = useState(initial.slab ?? "");
  // Each package belongs to one city (25 Dec 2026): only the typed city's are offered, by the
  // same rule as the server ("Shillong Airport" is Shillong). None yet = nothing to choose.
  const slabCity = cityOfPlace(config.hourly.cities.map((name) => ({ name })), city)?.name;
  const slabs = config.hourly.slabs.filter((h) => h.city === slabCity);
  const slab = (slabs.find((h) => h.id === slabPick) ?? slabs[0])?.id ?? "";
  const [hPick, setHPickup] = useState<When | null>(null);
  const hPickup = hPick ?? start;

  // Sightseeing
  const [loc, setLoc] = useState(initial.loc ?? "");
  const [days, setDays] = useState(initial.days ? String(initial.days) : "");

  const dropOptions = useMemo(() => {
    const tos = config.outstation.pairs.filter(([f]) => norm(f) === norm(from)).map(([, t]) => t);
    return tos.length ? tos : config.outstation.cities;
  }, [config, from]);
  const areaOptions = (airport: string) => {
    const list = config.airport.pairs.filter(([a]) => norm(a) === norm(airport)).map(([, area]) => area);
    return list.length ? list : config.airport.areas;
  };
  const durations = loc ? (config.sightseeing.locations.find((l) => l.id === loc)?.durations ?? []) : config.sightseeing.durations;

  const go = (search: CabSearch) => {
    setMsg("");
    navigate(searchHref(search));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === "sightseeing") {
      navigate(packagesHref(loc, days ? Number(days) : null));
      return;
    }
    if (tab === "outstation") {
      if (!from.trim() || !to.trim()) return setMsg("Please enter the pickup and drop locations.");
      if (norm(from) === norm(to)) return setMsg("Pickup and drop cannot be the same place.");
      if (!pickup || !ret) return;
      const problem = pickupProblem(pickup, "outstation", s) ?? (trip === "round" ? returnProblem(pickup, ret, s) : null);
      if (problem) return setMsg(problem);
      return go({ service: "outstation", trip, from: from.trim(), to: to.trim(), pickup, ret: trip === "round" ? ret : null });
    }
    if (tab === "airport") {
      if (!aFrom.trim() || !aTo.trim()) return setMsg("Please enter where the trip starts and ends.");
      if (!aPickup) return;
      const problem = pickupProblem(aPickup, "airport", s);
      if (problem) return setMsg(problem);
      return go({ service: "airport", dir, from: aFrom.trim(), to: aTo.trim(), pickup: aPickup });
    }
    if (!city.trim()) return setMsg("Please enter the city for your pickup.");
    if (!hPickup) return;
    const problem = pickupProblem(hPickup, "hourly", s);
    if (problem) return setMsg(problem);
    return go({ service: "hourly", city: city.trim(), slab, pickup: hPickup });
  };

  /**
   * The search as it stands, when the site has fares for it: its results are loaded ahead (the
   * unseen link in the form), so they open at once on "Search cabs" (client request, 25 Dec 2026).
   */
  const has = (pairs: [string, string][], a: string, b: string) => pairs.some(([x, y]) => norm(x) === norm(a) && norm(y) === norm(b));
  let ahead: string | null = null;
  if (tab === "sightseeing") ahead = packagesHref(loc, days ? Number(days) : null);
  else if (tab === "outstation") {
    if (pickup && ret && has(config.outstation.pairs, from, to)) ahead = searchHref({ service: "outstation", trip, from: from.trim(), to: to.trim(), pickup, ret: trip === "round" ? ret : null });
  } else if (tab === "airport") {
    if (aPickup && has(config.airport.pairs, dir === "from" ? aFrom : aTo, dir === "from" ? aTo : aFrom)) ahead = searchHref({ service: "airport", dir, from: aFrom.trim(), to: aTo.trim(), pickup: aPickup });
  } else if (hPickup && slab) ahead = searchHref({ service: "hourly", city: city.trim(), slab, pickup: hPickup });

  const outOfHours = () => setCallOpen(true);
  const card = (on: boolean) =>
    `flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-left sm:gap-2.5 sm:py-2.5 transition-colors ${on ? "border-river bg-jade/25" : "border-ink/12 hover:border-ink/30"}`;
  const toggle = (on: boolean) =>
    `relative min-h-9 cursor-pointer rounded-full px-1 py-1.5 font-display ${PHONE_FIT} sm:px-4 sm:py-2 sm:text-[0.9rem] font-semibold transition-colors ${on ? "bg-ink text-fog" : "text-moss hover:text-ink"}`;
  const tel = `tel:${s.phone.replace(/[^0-9+]/g, "")}`;

  let fields: React.ReactNode;
  let cols = 3;
  if (tab === "outstation") {
    cols = trip === "round" ? 4 : 3;
    fields = (
      <>
        <CityField
          label="Pickup location"
          value={from}
          onChange={setFrom}
          options={config.outstation.cities}
          action={
            // Swap pickup and drop, on the line between the two boxes: one above the other on phones, side by side from tablet up (28 Dec 2026).
            <button
              type="button"
              aria-label="Swap pickup and drop"
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
              className="absolute right-3 -bottom-[1.1875rem] z-10 grid size-8 cursor-pointer place-items-center rounded-full border border-ink/15 bg-fog text-river shadow-sm transition-colors hover:border-river hover:bg-river hover:text-fog sm:top-1/2 sm:-right-5 sm:bottom-auto sm:-translate-y-1/2 sm:[&>svg]:rotate-90"
            >
              <SwapIcon />
            </button>
          }
        />
        <CityField label="Drop location" value={to} onChange={setTo} options={dropOptions} />
        <WhenField label="Pickup date & time" value={pickup} onChange={setPickup} service="outstation" settings={s} onOutOfHours={outOfHours} />
        {trip === "round" ? <WhenField label="Return date & time" value={ret} onChange={setRet} service="outstation" settings={s} kind="return" after={pickup ?? undefined} onOutOfHours={outOfHours} /> : null}
      </>
    );
  } else if (tab === "airport") {
    const airportFirst = dir === "from";
    fields = (
      <>
        <CityField
          label={airportFirst ? "From (airport)" : "From"}
          value={aFrom}
          onChange={setAFrom}
          options={airportFirst ? config.airport.airports : areaOptions(aTo)}
          placeholder={airportFirst ? "Choose the airport" : "Type a city"}
        />
        <CityField
          label={airportFirst ? "To" : "To (airport)"}
          value={aTo}
          onChange={setATo}
          options={airportFirst ? areaOptions(aFrom) : config.airport.airports}
          placeholder={airportFirst ? "Type a city" : "Choose the airport"}
        />
        <WhenField label="Trip start date & time" value={aPickup} onChange={setAPickup} service="airport" settings={s} onOutOfHours={outOfHours} />
      </>
    );
  } else if (tab === "hourly") {
    cols = 4;
    fields = (
      <>
        <CityField label="City" value={city} onChange={setCity} options={config.hourly.cities} />
        <WhenField label={["Pickup date", "Pickup time"]} split value={hPickup} onChange={setHPickup} service="hourly" settings={s} onOutOfHours={outOfHours} />
        <ChoiceField label="Package" value={slab} onChange={setSlab} options={slabs.length ? slabs.map((h) => ({ value: h.id, label: h.label })) : [{ value: "", label: "Choose a city first" }]} />
      </>
    );
  } else {
    cols = 2;
    fields = (
      <>
        <ChoiceField
          label="Location"
          value={loc}
          onChange={(v) => {
            setLoc(v);
            setDays("");
          }}
          options={[{ value: "", label: "All locations" }, ...config.sightseeing.locations.map((l) => ({ value: l.id, label: l.name }))]}
        />
        <ChoiceField label="Duration" value={days} onChange={setDays} options={[{ value: "", label: "Any duration" }, ...durations.map((d) => ({ value: String(d), label: `${d} Day${d > 1 ? "s" : ""}` }))]} />
      </>
    );
  }

  return (
    <div data-compact="" className="flex flex-col gap-2.5 rounded-2xl border border-ink/10 bg-fog p-2 shadow-[0_30px_80px_-40px_rgb(8_44_41/0.45)] sm:gap-4 sm:p-3">
      <div role="tablist" aria-label="Booking type" className={`grid ${PHONE_ROW} ${GRID_COLS[tabs.length] ?? "grid-cols-4"} gap-1 rounded-xl bg-cloud p-1 max-sm:gap-0.5`}>
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              setMsg("");
            }}
            className={`flex min-h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-1 py-1.5 font-display leading-tight font-semibold text-moss transition-colors hover:text-ink aria-selected:bg-ink aria-selected:text-fog sm:gap-2 sm:px-3 sm:py-2.5 sm:text-[0.92rem] ${PHONE_FIT}`}
          >
            {/* Four tabs side by side leave no room for icons on a phone. */}
            <Icon className={`shrink-0 text-[1em] ${tabs.length > 3 ? "max-sm:hidden" : "max-[359px]:hidden"}`} />
            <span>
              {label}
              {id === "sightseeing" ? <span className="max-sm:hidden"> Taxi</span> : null}
            </span>
          </button>
        ))}
      </div>

      <form onSubmit={submit} noValidate className="relative flex flex-col gap-2 px-1 pb-1 sm:gap-3 sm:px-2 sm:pb-2">
        {ahead ? <Link href={ahead} prefetch tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute right-2 bottom-2 size-px opacity-0" /> : null}
        {tab === "outstation" ? (
          <div role="radiogroup" aria-label="Trip type" className="grid grid-cols-2 gap-1.5 max-sm:@container sm:max-w-[28rem] sm:gap-2">
            {(["oneway", "round"] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={trip === t} onClick={() => setTrip(t)} className={card(trip === t)}>
                <Dot on={trip === t} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-display font-semibold whitespace-nowrap max-sm:text-[min(0.85rem,4.6cqi)] sm:text-[0.95rem]">{t === "oneway" ? "One Way" : "Round Trip"}</span>
                  <span className="text-[0.75rem] text-moss max-sm:hidden">{t === "oneway" ? "Get dropped off" : "Keep the cab till return"}</span>
                </span>
              </button>
            ))}
          </div>
        ) : tab === "airport" ? (
          <div role="radiogroup" aria-label="Transfer type" className="flex gap-1 rounded-full max-sm:@container sm:self-start border border-ink/10 p-1">
            {(["from", "to"] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={dir === d}
                onClick={() => {
                  if (d === dir) return;
                  // Switching direction swaps From and To.
                  setDir(d);
                  setAFrom(aTo);
                  setATo(aFrom);
                }}
                className={toggle(dir === d)}
              >
                {d === "from" ? "Pickup from Airport" : "Drop to Airport"}
              </button>
            ))}
          </div>
        ) : null}

        <div className={`grid gap-2 max-sm:grid-cols-2 max-sm:gap-1.5 max-sm:[&>*:not([data-half])]:col-span-2 ${stacked ? "sm:grid-cols-2" : `sm:grid-cols-2 ${cols === 2 ? "lg:grid-cols-[1fr_1fr_auto]" : cols === 3 ? "lg:grid-cols-[1fr_1fr_1.3fr_auto]" : "lg:grid-cols-[1fr_1fr_1fr_1fr_auto]"}`}`}>
          {fields}
          <button
            type="submit"
            className={`group inline-flex min-h-12 cursor-pointer items-center justify-center gap-3 rounded-xl bg-mandarin px-6 font-display text-[1rem] font-semibold text-ink transition-transform sm:min-h-[4.25rem] sm:text-[1.02rem] duration-300 ease-out-expo hover:-translate-y-px sm:col-span-2 ${stacked ? "" : "lg:col-span-1"}`}
          >
            {tab === "sightseeing" ? "View packages" : "Search cabs"}
            <span className="grid size-7 place-items-center rounded-full bg-ink text-fog transition-transform sm:size-8 duration-500 ease-out-expo group-hover:translate-x-0.5">
              <ArrowRightIcon />
            </span>
          </button>
        </div>

        {msg ? (
          <p role="alert" className="rounded-xl bg-mandarin/15 px-4 py-3 text-[0.92rem] text-ink">
            {msg}
          </p>
        ) : null}
      </form>

      {/* A time outside the cab service hours: ask them to call. */}
      <Drawer open={callOpen} onOpenChange={setCallOpen} title="Please call us for this time">
        <div className="flex flex-col gap-5 p-5 md:p-6" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom, 0px))" }}>
          <p className="leading-relaxed text-ink/80">{serviceHoursMessage(s)}</p>
          <a href={tel} className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-ink px-5 py-3.5 font-display font-semibold text-fog transition-transform hover:-translate-y-px">
            <PhoneIcon />
            Call {s.phone}
          </a>
        </div>
      </Drawer>
    </div>
  );
}

function Dot({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`grid size-4 shrink-0 place-items-center rounded-full border-2 sm:size-4.5 ${on ? "border-river" : "border-ink/25"}`}>
      {on ? <span className="size-1.5 rounded-full bg-river sm:size-2" /> : null}
    </span>
  );
}

function SwapIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 4v16M8 4 4.5 7.5M8 4l3.5 3.5M16 20V4m0 16-3.5-3.5M16 20l3.5-3.5" />
    </svg>
  );
}
