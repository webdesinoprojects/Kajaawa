"use client";

/**
 * Add or change one cab type, route, airport transfer, hourly package or service area.
 * The shared editor frame (save, errors, leave warning) in its single-record mode;
 * this file only lays out each kind's fields.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { Lines, NumberField, PhotoField, Select, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import { errorBox } from "@/features/admin-shell/components/ui";
import { FARE_SCHEMAS, issueFields, type FareItems, type FareKind } from "../../cab-fares-admin.schema";
import type { AdminFare } from "../../cab-fares-admin.types";
import { norm } from "../../rules";
import { CabGrid, type CabOption } from "./cab-grid";

export type FareOptions = { cabs: CabOption[]; cabPages: { value: string; label: string }[] };

const BLANK: { [K in FareKind]: () => FareItems[K] } = {
  vehicles: () => ({ name: "", category: "", seats: 4, ac: true, extraKm: 0, extraHour: 0, waiting: 0, perExtraDay: 0, shape: "sedan", image: null, active: true }),
  routes: () => ({ from: "", to: "", distanceKm: 0, duration: "", page: null, fares: [] }),
  transfers: () => ({ airport: "", area: "", distanceKm: 0, duration: "", fares: [] }),
  hourly: () => ({ hours: 4, km: 40, fares: [] }),
  areas: () => ({ name: "", cities: [], stock: [] }),
};

const NAMES: Record<string, string> = {
  name: "Name", category: "Category", seats: "Seats", extraKm: "Extra km", extraHour: "Extra hour", waiting: "Waiting", perExtraDay: "Extra day",
  image: "Photo", from: "Pickup", to: "Drop", distanceKm: "Distance", duration: "Duration", page: "Cab page", fares: "Fare", airport: "Airport",
  area: "Area", hours: "Hours", km: "Km", cities: "City", stock: "Cab count", sortOrder: "Position",
  oneWay: "One way", round: "Round trip", pickup: "From the airport", drop: "To the airport", fare: "Fare", count: "Cabs",
};

const SECTIONS: Record<FareKind, readonly EditorSection[]> = {
  vehicles: [
    { id: "basics", title: "Cab type", roots: ["name", "category", "seats", "ac", "shape", "image", "active", "sortOrder"] },
    { id: "charges", title: "Extra charges", roots: ["extraKm", "extraHour", "waiting", "perExtraDay"] },
  ],
  routes: [
    { id: "basics", title: "Route", roots: ["from", "to", "distanceKm", "duration", "page", "sortOrder"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
  ],
  transfers: [
    { id: "basics", title: "Transfer", roots: ["airport", "area", "distanceKm", "duration", "sortOrder"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
  ],
  hourly: [
    { id: "basics", title: "Package", roots: ["hours", "km", "sortOrder"] },
    { id: "fares", title: "Fares", roots: ["fares"] },
  ],
  areas: [
    { id: "basics", title: "Area", roots: ["name", "cities", "sortOrder"] },
    { id: "stock", title: "Cabs available", roots: ["stock"] },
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
                <Select
                  path={["page"]}
                  label="Cab page for this route"
                  optional
                  options={options.cabPages}
                  hint="Its article shows under the search results. It is also the card destinations show for this route (on every destination whose places include the pickup or drop city)."
                />
                {!now.page ? (
                  <p className="text-[0.85rem] text-alert sm:col-span-2">
                    No cab page: this route still shows in the routes list on destination Cabs pages, but gets no card there, because a card needs a page to open. Add a cab page in Cab pages, then pick it here.
                  </p>
                ) : null}
                <Position />
              </EditorSectionCard>
              <EditorSectionCard id="fares" title="Fares">
                <CabGrid
                  path={["fares"]}
                  cabs={options.cabs}
                  label="Price per cab"
                  hint="Leave a row empty if that cab doesn't run this route. Round trip and extra day can be left empty."
                  columns={[{ name: "oneWay", label: "One way", money: true }, { name: "round", label: "Same-day round trip", money: true }, { name: "perExtraDay", label: "Extra day", money: true }]}
                />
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
              <EditorSectionCard id="fares" title="Fares">
                <CabGrid
                  path={["fares"]}
                  cabs={options.cabs}
                  label="Price per cab"
                  hint="Leave a box empty if that direction isn't offered."
                  columns={[{ name: "pickup", label: "From the airport", money: true }, { name: "drop", label: "To the airport", money: true }]}
                />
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
            <EditorSectionCard id="basics" title="Service area" text="Every city a cab picks up from must be in one area.">
              <Text path={["name"]} label="Area name" placeholder="Meghalaya" />
              <Position />
              <Lines path={["cities"]} label="Cities and airports" rows={7} />
            </EditorSectionCard>
            <EditorSectionCard id="stock" title="Cabs available">
              <CabGrid path={["stock"]} cabs={options.cabs} label="How many of each cab" hint="Empty or 0 shows that cab as sold out in this area." columns={[{ name: "count", label: "Cabs" }]} />
            </EditorSectionCard>
          </>
        );
      }}
    </ContentEditor>
  );
}
