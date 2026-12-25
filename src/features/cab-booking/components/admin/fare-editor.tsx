"use client";

/**
 * Add or change one cab type, route, airport transfer or hourly package.
 * The shared editor frame (save, errors, leave warning) in its single-record mode;
 * this file only lays out each kind's fields.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { useState } from "react";
import { getAt, NumberField, PhotoField, SearchChoices, SearchPick, Select, Text, Toggle, useEditor } from "@/features/admin-shell/components/form-kit";
import { errorBox } from "@/features/admin-shell/components/ui";
import { FARE_SCHEMAS, issueFields, type FareItems, type FareKind } from "../../cab-fares-admin.schema";
import type { AdminFare } from "../../cab-fares-admin.types";
import { norm } from "../../rules";
import { CabGrid, type CabOption } from "./cab-grid";
import { FIRST_GROUPS, RoundDaysFields } from "./round-days-fields";

export type FareOptions = {
  cabs: CabOption[];
  cabPages: { value: string; label: string }[];
  destinations: { value: string; label: string }[];
  /** Cab inventory's cities, A–Z. */
  cities: string[];
};

const BLANK: { [K in FareKind]: () => FareItems[K] } = {
  vehicles: () => ({ name: "", category: "", seats: 4, ac: true, shape: "sedan", image: null, active: true }),
  routes: () => ({ from: "", to: "", distanceKm: 0, duration: "", page: null, destinations: [], roundDays: [], fares: [] }),
  transfers: () => ({ airport: "", area: "", distanceKm: 0, duration: "", destinations: [], fares: [] }),
  hourly: () => ({ city: "", destinations: [], hours: 4, km: 40, fares: [] }),
};

const NAMES: Record<string, string> = {
  name: "Name", category: "Category", seats: "Seats", perExtraDay: "Extra day",
  image: "Photo", from: "Pickup", to: "Drop", distanceKm: "Distance", duration: "Duration", page: "Cab page", fares: "Fare", airport: "Airport",
  city: "City", area: "Area", hours: "Hours", km: "Km", cities: "City", stock: "Cab count", sortOrder: "Position",
  destinations: "Destination", oneWay: "One way", round: "Round trip", roundDays: "Day group", perDay: "Price per day", pickup: "From the airport", drop: "To the airport", fare: "Fare", count: "Cabs",
};

const SECTIONS: Record<FareKind, readonly EditorSection[]> = {
  vehicles: [
    { id: "basics", title: "Cab type", roots: ["name", "category", "seats", "ac", "shape", "image", "active", "sortOrder"] },
  ],
  routes: [
    { id: "basics", title: "Route", roots: ["from", "to", "distanceKm", "duration", "page", "sortOrder"] },
    { id: "where", title: "Where this route shows", roots: ["destinations"] },
    { id: "fares", title: "Fares", roots: ["fares", "roundDays"] },
  ],
  transfers: [
    { id: "basics", title: "Transfer", roots: ["airport", "area", "distanceKm", "duration", "sortOrder"] },
    { id: "where", title: "Where this transfer shows", roots: ["destinations"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
  ],
  hourly: [
    { id: "basics", title: "Package", roots: ["city", "hours", "km", "sortOrder"] },
    { id: "where", title: "Where this package shows", roots: ["destinations"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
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
              <EditorSectionCard id="basics" title="Cab type" text="Extra km, hour, waiting and day charges are set per city, in Cab inventory.">
                <Text path={["name"]} label="Name customers see" placeholder="Dzire / Similar" />
                <Text path={["category"]} label="Category" placeholder="Sedan" />
                <NumberField path={["seats"]} label="Passenger seats" />
                <Select path={["shape"]} label="Drawing" hint="Shown while there is no photo." options={[{ value: "hatch", label: "Hatchback" }, { value: "sedan", label: "Sedan" }, { value: "suv", label: "SUV" }, { value: "van", label: "Van / bus" }]} />
                <Toggle path={["ac"]} label="Air conditioned" />
                <PhotoField path={["image"]} label="Photo" nullable />
                <Toggle path={["active"]} label="Show on the website" hint="Untick to hide this cab everywhere. Its fares are kept for when it returns." />
                <Position />
              </EditorSectionCard>
            </>
          );
        }
        if (kind === "routes") {
          return (
            <>
              <EditorSectionCard id="basics" title="Route" text="One direction. Add the return as its own route.">
                <Text path={["from"]} label="Pickup city" hint="Must have the name of a city in Cab inventory in it, e.g. Guwahati Airport for Guwahati." />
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
              <EditorSectionCard id="basics" title="Hourly package" text="One city's package, with its own prices. For the same hours in another city, add another package.">
                <HourlyCity options={options} />
                <NumberField path={["hours"]} label="Hours" />
                <NumberField path={["km"]} label="Km included" />
                <Position />
              </EditorSectionCard>
              <EditorSectionCard id="where" title="Where this package shows" text="It always shows in the Hourly search for its city, on /cars/ and on the city's own taxi page (Shillong: /shillong-taxi/). Tick the destinations whose Cabs page should list it too.">
                <SearchChoices path={["destinations"]} label="Destinations" options={options.destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="Type the first letters to find one; draft destinations are marked. With none ticked it shows on no destination's Cabs page." />
              </EditorSectionCard>
              <EditorSectionCard id="fares" title="Fares">
                <CabGrid path={["fares"]} cabs={options.cabs} label="Price per cab" hint="Leave a row empty if that cab isn't offered." columns={[{ name: "fare", label: "Fare", money: true }]} />
              </EditorSectionCard>
            </>
          );
        }
        return null;
      }}
    </ContentEditor>
  );
}

/**
 * The package's city, found by typing (there may be dozens). From Cab inventory's cities, so its name
 * always matches the cabs' city; one since renamed or removed shows as "(not in the list)".
 */
function HourlyCity({ options }: { options: FareOptions }) {
  const cities = options.cities;
  return (
    <SearchPick
      path={["city"]}
      label="City"
      options={cities.map((name) => ({ value: name, label: name }))}
      placeholder="Search cities, e.g. “shi” for Shillong"
      emptyText="No city picked."
      hint={cities.length ? "The cities in Cab inventory. A new one is added there." : "No cities yet. Add one in Cab inventory first."}
    />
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
  const { data, set, disabled } = useEditor();
  const rows = (getAt(data, ["fares"]) as FareRow[] | undefined) ?? [];
  // Priced per day by trip length (25 Dec 2026) while the route has day groups.
  const groups = (getAt(data, ["roundDays"]) as (number | null)[] | undefined) ?? [];
  const byLength = groups.length > 0;
  // The groups typed before switching to the other way, so switching back finds them (their prices stay in the rows).
  const [lastGroups, setLastGroups] = useState<(number | null)[]>(FIRST_GROUPS);
  const [round, setRound] = useState(() => byLength || rows.some((r) => has(r.round)));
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
            if (!on) {
              clear(["round", "perExtraDay", "perDay"]);
              set(["roundDays"], []);
              setLastGroups(FIRST_GROUPS);
            }
          }}
        />
      </div>
      <CabGrid
        path={["fares"]}
        cabs={cabs}
        label="One way"
        hint="Price for each cab that runs this route. Leave a cab empty if it doesn't."
        columns={[{ name: "oneWay", label: "Price", money: true }]}
        elsewhere={["round", "perExtraDay", "perDay"]}
      />
      {round && roundCabs.length ? (
        <fieldset disabled={disabled} className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-[0.9rem] font-medium">How round trips are priced</legend>
          {[
            { on: !byLength, label: "Same price for every extra day", text: "A same-day price, plus one amount for each extra day.", pick: () => { setLastGroups(groups); set(["roundDays"], []); } },
            { on: byLength, label: "Price per day changes with trip length", text: "E.g. 4 days at ₹3,500 a day, 10 days and onwards at ₹2,500 a day.", pick: () => set(["roundDays"], lastGroups) },
          ].map((o) => (
            <label key={o.label} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${o.on ? "border-river bg-river/6" : "border-ink/10 bg-fog/40"}`}>
              <input type="radio" name="round-pricing" checked={o.on} onChange={() => (o.on ? undefined : o.pick())} className="mt-1 size-4 accent-river" />
              <span>
                <span className="block font-medium">{o.label}</span>
                <span className="block text-[0.85rem] text-moss">{o.text}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {round ? (
        roundCabs.length && byLength ? (
          <RoundDaysFields cabs={roundCabs} />
        ) : roundCabs.length ? (
          <CabGrid
            path={["fares"]}
            cabs={roundCabs}
            label="Round trip"
            hint="Same-day price, and what each extra day adds when the trip lasts longer. Leave a cab empty if it doesn't do round trips; an empty extra day uses the pickup city's own (Cab inventory → Extra charges). Only cabs with a one-way price are listed."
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
