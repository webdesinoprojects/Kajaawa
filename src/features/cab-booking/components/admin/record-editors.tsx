"use client";

/** The cab booking settings and the booking terms: one record each, always live. */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { Choices, getAt, Lines, List, LongText, NumberField, PhotoField, SearchChoices, Text, Toggle, useEditor } from "@/features/admin-shell/components/form-kit";
import { bookingSettingsEditSchema, issueFields, termsEditSchema } from "../../cab-fares-admin.schema";
import type { AdminFareRecord } from "../../cab-fares-admin.types";

type Data = Record<string, unknown>;

const SETTINGS_SECTIONS: readonly EditorSection[] = [
  { id: "online", title: "Online cab booking", roots: ["onlineBooking"] },
  { id: "payment", title: "Payment", roots: ["partPercent", "packagePartPercent", "holdMinutes", "freeCancelHours"] },
  { id: "times", title: "Dates and times", roots: ["minLeadMinutes", "maxAdvanceDays", "defaultPickupHour", "serviceHours", "airportFreeWait"] },
  { id: "places", title: "Places and notes", roots: ["hourlyCities", "hourlyDestinations", "locations", "dropNote"] },
];

const NAMES: Record<string, string> = {
  onlineBooking: "Book cabs online",
  partPercent: "Part payment (cabs)", packagePartPercent: "Part payment (packages)", holdMinutes: "Hold", freeCancelHours: "Free cancellation",
  minLeadMinutes: "Notice", maxAdvanceDays: "Days ahead", defaultPickupHour: "Default hour", serviceHours: "Service hours", airportFreeWait: "Free waiting",
  hourlyCities: "Hourly city", hourlyDestinations: "Destination", locations: "Location", id: "Short name", dropNote: "Drop note", notices: "Notice", sections: "Terms",
};

function recordProps(name: "settings" | "terms", initial: AdminFareRecord<unknown>) {
  return {
    bodyKey: "content",
    api: `${ADMIN_API}/cab-fares/${name}/`,
    adminPath: ADMIN_PATHS.cabFares,
    publicPath: null,
    single: true,
    initial: { id: initial.id, slug: "", status: "published" as const, version: initial.version, data: initial.content as Data },
    blank: () => initial.content as Data,
    names: NAMES,
  };
}

/**
 * Where each hourly-rental city shows (17 Dec 2026): the destinations whose Cabs page lists it
 * under "Hourly rentals", ticked per city like the other price rows. Kept by city name, so a
 * renamed city starts with none; a city taken off the list above loses its ticks on save.
 */
function HourlyTicks({ destinations }: { destinations: { value: string; label: string }[] }) {
  const { data } = useEditor();
  const cities = ((getAt(data, ["hourlyCities"]) as string[] | undefined) ?? []).map((c) => c.trim()).filter(Boolean);
  if (!cities.length) return null;
  return (
    <div className="flex flex-col gap-4 sm:col-span-2">
      <p className="text-[0.9rem] font-medium">Where each hourly city shows</p>
      <p className="text-[0.82rem] text-moss">
        The destinations whose Cabs page lists the city under “Hourly rentals”. Ticked by city name: rename a city and it starts with none. A city with none ticked is on no destination&apos;s Cabs page.
      </p>
      {cities.map((city) => (
        <SearchChoices key={city} path={["hourlyDestinations", city]} label={city} options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="Type the first letters to find one; draft destinations are marked." />
      ))}
    </div>
  );
}

export function BookingSettingsEditor({ initial, canEdit, destinations }: { initial: AdminFareRecord<unknown>; canEdit: boolean; destinations: { value: string; label: string }[] }) {
  return (
    <ContentEditor<Data>
      {...recordProps("settings", initial)}
      canEdit={canEdit}
      sections={SETTINGS_SECTIONS}
      check={(data) => {
        const parsed = bookingSettingsEditSchema.safeParse(data);
        return parsed.success ? null : issueFields(parsed.error);
      }}
    >
      {() => (
        <>
          <EditorSectionCard id="online" title="Online cab booking" text="One switch for every cab: the cab search, cab pages, taxi pages and taxi packages. Tours have their own switch in each tour.">
            <Toggle
              path={["onlineBooking"]}
              label="Book cabs online"
              hint="Off: customers still see the fares, but choosing a cab opens “Send query” and nobody can pay for a cab online. On: customers book and pay online, except on cab pages and taxi packages whose own “Book online” is off."
            />
          </EditorSectionCard>

          <EditorSectionCard id="payment" title="Payment">
            <NumberField path={["partPercent"]} label="Part payment for cabs (%)" />
            <NumberField path={["packagePartPercent"]} label="Part payment for packages (%)" />
            <NumberField path={["holdMinutes"]} label="Hold an unpaid booking (minutes)" hint="How long the cab is held while the customer pays. At least 16 (Cashfree needs over 15)." />
            <NumberField path={["freeCancelHours"]} label="Free cancellation until (hours before)" />
          </EditorSectionCard>

          <EditorSectionCard id="times" title="Dates and times" text="India time, 24-hour clock.">
            <NumberField path={["minLeadMinutes"]} label="Notice needed (minutes)" />
            <NumberField path={["maxAdvanceDays"]} label="Bookings open (days ahead)" />
            <NumberField path={["serviceHours", "start"]} label="Cabs run from (hour)" />
            <NumberField path={["serviceHours", "end"]} label="Cabs run until (hour)" />
            <Choices
              path={["serviceHours", "services"]}
              label="Services these hours apply to"
              options={[{ value: "outstation", label: "Outstation" }, { value: "sightseeing", label: "Sightseeing" }, { value: "airport", label: "Airport" }, { value: "hourly", label: "Hourly" }]}
            />
            <NumberField path={["defaultPickupHour"]} label="Pickup hour filled in by default" />
            <NumberField path={["airportFreeWait"]} label="Free waiting after landing (minutes)" />
          </EditorSectionCard>

          <EditorSectionCard id="places" title="Places and notes">
            <Lines path={["hourlyCities"]} label="Cities with hourly rental" rows={4} hint="Each must be in a service area." />
            <HourlyTicks destinations={destinations} />
            <List<{ id: string; name: string; image?: string | null }>
              path={["locations"]}
              label="Taxi package locations"
              hint="A location used by a package can't be removed."
              addLabel="Add location"
              make={() => ({ id: "", name: "" })}
              title={(l) => l.name || "New location"}
            >
              {(p) => (
                <>
                  <Text path={[...p, "name"]} label="Name" />
                  <Text path={[...p, "id"]} label="Short name" hint="Used in the address: lower-case letters and dashes. Don't change it once packages use it." />
                  <PhotoField path={[...p, "image"]} label="Card photo" nullable hint="Shown on the “Taxi packages in other places” card. Empty uses the cover photo of this location's first package." />
                </>
              )}
            </List>
            <LongText path={["dropNote"]} label="Note about the drop address" rows={3} />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}

const TERM_GROUPS = [
  ["inclusions", "Inclusions"],
  ["exclusions", "Exclusions"],
  ["cab", "Cab details"],
  ["cancellation", "Cancellation policy"],
  ["luggage", "Luggage"],
  ["other", "Other"],
] as const;

const TERMS_SECTIONS: readonly EditorSection[] = [
  { id: "notices", title: "Notices", roots: ["notices"] },
  { id: "tabs", title: "Policy tabs", roots: ["sections"] },
];

export function TermsEditor({ initial, canEdit }: { initial: AdminFareRecord<unknown>; canEdit: boolean }) {
  return (
    <ContentEditor<Data>
      {...recordProps("terms", initial)}
      canEdit={canEdit}
      sections={TERMS_SECTIONS}
      check={(data) => {
        const parsed = termsEditSchema.safeParse(data);
        return parsed.success ? null : issueFields(parsed.error);
      }}
    >
      {() => (
        <>
          <EditorSectionCard id="notices" title="Notices" text="Shown on the Review booking screen.">
            <Lines path={["notices"]} label="Notices" rows={5} />
          </EditorSectionCard>
          <EditorSectionCard id="tabs" title="Policy tabs" text="Each tab of “All inclusions and policies”. An empty tab is not shown.">
            {TERM_GROUPS.map(([group, label]) => (
              <List<[string, string]> key={group} path={["sections", group]} label={label} addLabel="Add line" make={() => ["", ""]} title={(item) => item[0] || "New line"}>
                {(p) => (
                  <>
                    <Text path={[...p, 0]} label="Heading" wide />
                    <LongText path={[...p, 1]} label="Details" rows={2} />
                  </>
                )}
              </List>
            ))}
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}
