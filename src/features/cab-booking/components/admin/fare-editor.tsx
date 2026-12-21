"use client";

/**
 * Add or change one cab type, route, airport transfer, hourly package or service area.
 * The shared editor frame (save, errors, leave warning) in its single-record mode;
 * this file only lays out each kind's fields.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { useState } from "react";
import { Choices, getAt, Lines, List, NumberField, PhotoField, SearchChoices, SearchPick, Select, Text, Toggle, useEditor } from "@/features/admin-shell/components/form-kit";
import { errorBox } from "@/features/admin-shell/components/ui";
import { FARE_SCHEMAS, issueFields, type FareItems, type FareKind } from "../../cab-fares-admin.schema";
import type { AdminFare } from "../../cab-fares-admin.types";
import { areaOfPlace, norm } from "../../rules";
import { CabGrid, type CabOption } from "./cab-grid";

export type FareOptions = {
  cabs: CabOption[];
  cabPages: { value: string; label: string }[];
  destinations: { value: string; label: string }[];
  /** Every pickup place routes, transfers, packages and hourly rentals use. */
  pickups: string[];
  /** Every state's saved stock cities (the edited state's own are left out on its page). */
  stockCities: { areaId: string; area: string; name: string; places: string[] }[];
};

const BLANK: { [K in FareKind]: () => FareItems[K] } = {
  vehicles: () => ({ name: "", category: "", seats: 4, ac: true, extraKm: 0, extraHour: 0, waiting: 0, perExtraDay: 0, shape: "sedan", image: null, active: true }),
  routes: () => ({ from: "", to: "", distanceKm: 0, duration: "", page: null, destinations: [], fares: [] }),
  transfers: () => ({ airport: "", area: "", distanceKm: 0, duration: "", destinations: [], fares: [] }),
  hourly: () => ({ hours: 4, km: 40, fares: [] }),
  areas: () => ({ name: "", cities: [], stockCities: [] }),
};

const NAMES: Record<string, string> = {
  name: "Name", category: "Category", seats: "Seats", extraKm: "Extra km", extraHour: "Extra hour", waiting: "Waiting", perExtraDay: "Extra day",
  image: "Photo", from: "Pickup", to: "Drop", distanceKm: "Distance", duration: "Duration", page: "Cab page", fares: "Fare", airport: "Airport",
  area: "Area", hours: "Hours", km: "Km", cities: "City", stock: "Cab count", sortOrder: "Position",
  stockCities: "Stock city", places: "Pickup points",
  destinations: "Destination", oneWay: "One way", round: "Round trip", pickup: "From the airport", drop: "To the airport", fare: "Fare", count: "Cabs",
};

const SECTIONS: Record<FareKind, readonly EditorSection[]> = {
  vehicles: [
    { id: "basics", title: "Cab type", roots: ["name", "category", "seats", "ac", "shape", "image", "active", "sortOrder"] },
    { id: "charges", title: "Extra charges", roots: ["extraKm", "extraHour", "waiting", "perExtraDay"] },
  ],
  routes: [
    { id: "basics", title: "Route", roots: ["from", "to", "distanceKm", "duration", "page", "sortOrder"] },
    { id: "where", title: "Where this route shows", roots: ["destinations"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
  ],
  transfers: [
    { id: "basics", title: "Transfer", roots: ["airport", "area", "distanceKm", "duration", "sortOrder"] },
    { id: "where", title: "Where this transfer shows", roots: ["destinations"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
  ],
  hourly: [
    { id: "basics", title: "Package", roots: ["hours", "km", "sortOrder"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
  ],
  areas: [
    { id: "basics", title: "Area", roots: ["name", "cities", "sortOrder"] },
    { id: "stock-cities", title: "Stock cities", roots: ["stockCities"] },
  ],
};

const Position = () => <NumberField path={["sortOrder"]} label="Position in lists" optional hint="Smaller comes first. Empty keeps the current place." />;

/** Old search links name the cities, so a rename stops them finding the fare. */
function RenameWarning({ before, after }: { before: string[]; after: string[] }) {
  const renamed = before.flatMap((old, i) => (old && norm(old) !== norm(after[i] ?? "") ? [old] : []));
  if (!renamed.length) return null;
  return (
    <p role="alert" className={`${errorBox} sm:col-span-2`}>
      You are renaming {renamed.join(" and ")}. Links and bookmarks that search for the old name will stop finding this fare and will ask the visitor to call instead.
    </p>
  );
}

export function FareEditor({ kind, initial, canEdit, options }: { kind: FareKind; initial: AdminFare<unknown> | null; canEdit: boolean; options: FareOptions }) {
  const list = `${ADMIN_PATHS.cabFares}${kind}/`;
  const api = `${ADMIN_API}/cab-fares/${kind}/`;
  const before = initial?.item as Record<string, unknown> | undefined;
  const check = (data: object) => {
    const parsed = FARE_SCHEMAS[kind].safeParse(data);
    return parsed.success ? null : issueFields(parsed.error);
  };

  return (
    <ContentEditor<Record<string, unknown>>
      bodyKey="item"
      api={initial ? `${api}${initial.id}/` : api}
      adminPath={list}
      publicPath={null}
      single
      initial={initial && { id: initial.id, slug: "", status: "published", version: initial.version, data: initial.item as Record<string, unknown> }}
      blank={() => BLANK[kind]() as Record<string, unknown>}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS[kind]}
      names={NAMES}
    >
      {({ data }) => {
        const now = data as Record<string, string>;
        if (kind === "vehicles") {
          return (
            <>
              <EditorSectionCard id="basics" title="Cab type">
                <Text path={["name"]} label="Name customers see" placeholder="Dzire / Similar" />
                <Text path={["category"]} label="Category" placeholder="Sedan" />
                <NumberField path={["seats"]} label="Passenger seats" />
                <Select path={["shape"]} label="Drawing" hint="Shown while there is no photo." options={[{ value: "hatch", label: "Hatchback" }, { value: "sedan", label: "Sedan" }, { value: "suv", label: "SUV" }, { value: "van", label: "Van / bus" }]} />
                <Toggle path={["ac"]} label="Air conditioned" />
                <PhotoField path={["image"]} label="Photo" nullable />
                <Toggle path={["active"]} label="Show on the website" hint="Untick to hide this cab everywhere. Its fares are kept for when it returns." />
                <Position />
              </EditorSectionCard>
              <EditorSectionCard id="charges" title="Extra charges" text="In rupees, beyond what a fare includes.">
                <NumberField path={["extraKm"]} label="Per extra km" prefix="₹" />
                <NumberField path={["extraHour"]} label="Per extra hour (hourly rentals)" prefix="₹" />
                <NumberField path={["waiting"]} label="Per hour of waiting" prefix="₹" />
                <NumberField path={["perExtraDay"]} label="Per extra day (round trips)" prefix="₹" hint="A route can set its own." />
              </EditorSectionCard>
            </>
          );
        }
        if (kind === "routes") {
          return (
            <>
              <EditorSectionCard id="basics" title="Route" text="One direction. Add the return as its own route.">
                <Text path={["from"]} label="Pickup city" hint="Must be in a service area." />
                <Text path={["to"]} label="Drop city" />
                {before ? <RenameWarning before={[before.from as string, before.to as string]} after={[now.from ?? "", now.to ?? ""]} /> : null}
                <NumberField path={["distanceKm"]} label="Distance (km)" />
                <Text path={["duration"]} label="Duration" placeholder="3 hrs" />
                <Position />
                <SearchPick
                  path={["page"]}
                  label="Cab page for this route"
                  options={options.cabPages}
                  placeholder="Search cab pages, e.g. “guw shi” for Guwahati to Shillong"
                  emptyText="No cab page picked."
                  hint="Gives this route its article (shown under the search results) and its photo card on destination Cabs pages. Pages are made in Admin → Cab pages."
                />
                {!now.page ? (
                  <p className="text-[0.85rem] text-alert sm:col-span-2">
                    Without a cab page this route is only a line in the routes list, with no photo card. Make one in Cab pages, then pick it here.
                  </p>
                ) : null}
              </EditorSectionCard>
              <EditorSectionCard
                id="where"
                title="Where this route shows"
                text="The destinations whose Cabs page lists this route in its “Popular outstation routes” (with its fares). Each ticked destination lists it by itself; the card with a photo comes from the cab page's own ticks."
              >
                <SearchChoices path={["destinations"]} label="Destinations" options={options.destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="Type the first letters to find one; draft destinations are marked. With none ticked it shows on no destination's Cabs page." />
              </EditorSectionCard>
              <EditorSectionCard id="fares" title="Fares" text="Tick the trips this route offers. Each has its own prices.">
                <RouteFares cabs={options.cabs} />
              </EditorSectionCard>
            </>
          );
        }
        if (kind === "transfers") {
          return (
            <>
              <EditorSectionCard id="basics" title="Airport transfer" text="Covers the pickup from the airport and the drop back.">
                <Text path={["airport"]} label="Airport" placeholder="Guwahati Airport" />
                <Text path={["area"]} label="Town or area" />
                {before ? <RenameWarning before={[before.airport as string, before.area as string]} after={[now.airport ?? "", now.area ?? ""]} /> : null}
                <NumberField path={["distanceKm"]} label="Distance (km)" />
                <Text path={["duration"]} label="Duration" placeholder="1 hr 30 min" />
                <Position />
              </EditorSectionCard>
              <EditorSectionCard id="where" title="Where this transfer shows" text="The destinations whose Cabs page lists this transfer in its “Airport transfers” (with its fares). Each ticked destination lists it by itself.">
                <SearchChoices path={["destinations"]} label="Destinations" options={options.destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="Type the first letters to find one; draft destinations are marked. With none ticked it shows on no destination's Cabs page." />
              </EditorSectionCard>
              <EditorSectionCard id="fares" title="Fares" text="Tick the directions this transfer offers. Each has its own prices.">
                <TransferFares cabs={options.cabs} />
              </EditorSectionCard>
            </>
          );
        }
        if (kind === "hourly") {
          return (
            <>
              <EditorSectionCard id="basics" title="Hourly package">
                <NumberField path={["hours"]} label="Hours" />
                <NumberField path={["km"]} label="Km included" />
                <Position />
              </EditorSectionCard>
              <EditorSectionCard id="fares" title="Fares">
                <CabGrid path={["fares"]} cabs={options.cabs} label="Price per cab" hint="Leave a row empty if that cab isn't offered." columns={[{ name: "fare", label: "Fare", money: true }]} />
              </EditorSectionCard>
            </>
          );
        }
        return (
          <>
            <EditorSectionCard
              id="basics"
              title="Service area"
              text="The places we have cabs in. Every route, airport transfer, package and hourly city must start in one area; the website says we have no cabs anywhere else. Its stock cities are below."
            >
              <Text path={["name"]} label="Area name" placeholder="Meghalaya" />
              <Position />
              <Lines path={["cities"]} label="Cities and airports" rows={7} />
            </EditorSectionCard>
            <EditorSectionCard
              id="stock-cities"
              title="Stock cities"
              text="Cabs are counted per city: every trip that starts at one of a city's pickup points uses that city's cabs. How many cabs each city has, on each date, is set in Cab inventory."
            >
              <StockCities areaId={initial?.id ?? null} options={options} />
            </EditorSectionCard>
          </>
        );
      }}
    </ContentEditor>
  );
}

type StockCityRow = { id?: string; name: string; places: string[] };

/**
 * A state's stock cities: a name and ticks for the pickup points that use its cabs. The ticks
 * offer the pickup points in this state (by its "Cities and airports"); a point ticked in another
 * state's city isn't offered. Points with no city get a warning: trips from them show Sold out
 * (client decision, 21 Dec 2026: allowed, with a warning).
 */
function StockCities({ areaId, options }: { areaId: string | null; options: FareOptions }) {
  const { data } = useEditor();
  const towns = ((getAt(data, ["cities"]) as string[] | undefined) ?? []).filter((c) => c.trim());
  const cities = (getAt(data, ["stockCities"]) as StockCityRow[] | undefined) ?? [];
  const elsewhere = options.stockCities.filter((c) => c.areaId !== areaId);
  const inOtherState = (place: string) => elsewhere.find((c) => c.places.some((p) => norm(p) === norm(place)));
  const here = options.pickups.filter((place) => areaOfPlace([{ cities: towns }], place) && !inOtherState(place));
  const ticked = new Set(cities.flatMap((c) => c.places.map(norm)));
  const missing = here.filter((place) => !ticked.has(norm(place)));
  return (
    <>
      {missing.length ? (
        <div role="status" className="rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.9rem] sm:col-span-2">
          <p className="font-semibold">Pickup points with no stock city</p>
          <p className="mt-1 text-moss">Trips starting here show “Sold out” until a city below ticks them: {missing.join(", ")}.</p>
        </div>
      ) : null}
      <List<StockCityRow>
        path={["stockCities"]}
        label="Cities"
        hint="One pickup point can be in one city only. Cab numbers stay with a city when you rename it."
        make={() => ({ name: "", places: [] })}
        title={(c) => (c.name ? `${c.name} · ${c.places.length} pickup point${c.places.length === 1 ? "" : "s"}` : "New city")}
        addLabel="Add city"
      >
        {(path, city) => {
          const own = new Set(city.places.map(norm));
          const takenHere = (place: string) => cities.find((c) => c !== city && c.places.some((p) => norm(p) === norm(place)));
          const choices = here.map((place) => {
            const other = own.has(norm(place)) ? undefined : takenHere(place);
            return { value: place, label: other ? `${place} (in ${other.name || "another city"})` : place };
          });
          return (
            <>
              <Text path={[...path, "name"]} label="City name" placeholder="Guwahati" />
              <Choices
                path={[...path, "places"]}
                label="Pickup points that use its cabs"
                hint={here.length ? "e.g. Guwahati: Guwahati, Guwahati Airport, Guwahati City, Guwahati hotel." : "No pickup points in this state yet: add its towns above, or add routes, transfers or packages that start here."}
                options={choices}
              />
            </>
          );
        }}
      </List>
    </>
  );
}

type FareRow = { vehicle: string } & Record<string, unknown>;
const has = (v: unknown) => v !== undefined && v !== null;

/** A tick for one kind of trip ("One way", "Round trip"). */
function TripTick({ label, text, checked, locked, onChange }: { label: string; text: string; checked: boolean; locked?: boolean; onChange?: (on: boolean) => void }) {
  const { disabled } = useEditor();
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border p-4 ${checked ? "border-river bg-river/6" : "border-ink/10 bg-fog/40"} ${locked || disabled ? "cursor-default" : "cursor-pointer"}`}
    >
      <input type="checkbox" checked={checked} disabled={locked || disabled} onChange={(e) => onChange?.(e.target.checked)} className="mt-1 size-4 accent-river" />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-[0.85rem] text-moss">{text}</span>
      </span>
    </label>
  );
}

/** Clears these boxes in every row of the fares list (a row left with nothing is dropped). */
function useClearColumns() {
  const { set } = useEditor();
  return (names: string[]) =>
    set(["fares"], (current: unknown) =>
      ((current as FareRow[] | undefined) ?? [])
        .map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !names.includes(k))) as FareRow)
        .filter((r) => Object.entries(r).some(([k, v]) => k !== "vehicle" && has(v))),
    );
}

/**
 * A route's fares as one block per trip (20 Dec 2026). One way is always offered (every cab on
 * a route has a one-way price); Round trip is ticked when any cab has a round-trip price, and
 * unticking it clears those prices.
 */
function RouteFares({ cabs }: { cabs: readonly CabOption[] }) {
  const { data } = useEditor();
  const rows = (getAt(data, ["fares"]) as FareRow[] | undefined) ?? [];
  const [round, setRound] = useState(() => rows.some((r) => has(r.round)));
  const clear = useClearColumns();
  const roundCabs = cabs.filter((c) => rows.some((r) => r.vehicle === c.key && (has(r.oneWay) || has(r.round) || has(r.perExtraDay))));

  return (
    <div className="flex flex-col gap-6 sm:col-span-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <TripTick label="One way" text="Drop at the destination. Always offered." checked locked />
        <TripTick
          label="Round trip"
          text="Go and come back, on the same day or over several days."
          checked={round}
          onChange={(on) => {
            setRound(on);
            if (!on) clear(["round", "perExtraDay"]);
          }}
        />
      </div>
      <CabGrid
        path={["fares"]}
        cabs={cabs}
        label="One way"
        hint="Price for each cab that runs this route. Leave a cab empty if it doesn't."
        columns={[{ name: "oneWay", label: "Price", money: true }]}
        elsewhere={["round", "perExtraDay"]}
      />
      {round ? (
        roundCabs.length ? (
          <CabGrid
            path={["fares"]}
            cabs={roundCabs}
            label="Round trip"
            hint="Same-day price, and what each extra day adds when the trip lasts longer. Leave a cab empty if it doesn't do round trips; an empty extra day uses the cab type's own (Cab types). Only cabs with a one-way price are listed."
            columns={[
              { name: "round", label: "Same day", money: true },
              { name: "perExtraDay", label: "Each extra day", money: true },
            ]}
            rowErrors={false}
          />
        ) : (
          <p className="rounded-xl border border-dashed border-ink/20 p-4 text-[0.88rem] text-moss">Fill in a one-way price first; each cab with one can then get a round-trip price here.</p>
        )
      ) : null}
    </div>
  );
}

/** An airport transfer's fares as one block per direction (20 Dec 2026); unticking one clears its prices. */
function TransferFares({ cabs }: { cabs: readonly CabOption[] }) {
  const { data } = useEditor();
  const rows = (getAt(data, ["fares"]) as FareRow[] | undefined) ?? [];
  const isNew = rows.length === 0;
  const [from, setFrom] = useState(() => isNew || rows.some((r) => has(r.pickup)));
  const [to, setTo] = useState(() => isNew || rows.some((r) => has(r.drop)));
  const clear = useClearColumns();

  return (
    <div className="flex flex-col gap-6 sm:col-span-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <TripTick
          label="From the airport"
          text="Pick up at the airport, drop in town."
          checked={from}
          onChange={(on) => {
            setFrom(on);
            if (!on) clear(["pickup"]);
          }}
        />
        <TripTick
          label="To the airport"
          text="Pick up in town, drop at the airport."
          checked={to}
          onChange={(on) => {
            setTo(on);
            if (!on) clear(["drop"]);
          }}
        />
      </div>
      {from ? (
        <CabGrid
          path={["fares"]}
          cabs={cabs}
          label="From the airport"
          hint="Leave a cab empty if it doesn't do this trip."
          columns={[{ name: "pickup", label: "Price", money: true }]}
          elsewhere={["drop"]}
        />
      ) : null}
      {to ? (
        <CabGrid
          path={["fares"]}
          cabs={cabs}
          label="To the airport"
          hint="Leave a cab empty if it doesn't do this trip."
          columns={[{ name: "drop", label: "Price", money: true }]}
          elsewhere={["pickup"]}
          rowErrors={!from}
        />
      ) : null}
      {!from && !to ? <p className="text-[0.88rem] text-alert">Tick at least one direction, or this transfer has no fares.</p> : null}
    </div>
  );
}
