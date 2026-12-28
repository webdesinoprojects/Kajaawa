"use client";

/** The cab booking settings: one record, always live. (The booking terms: terms-editor.tsx.) */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { Choices, NumberField } from "@/features/admin-shell/components/form-kit";
import { bookingSettingsEditSchema, issueFields } from "../../cab-fares-admin.schema";
import type { AdminFareRecord } from "../../cab-fares-admin.types";

type Data = Record<string, unknown>;

const SETTINGS_SECTIONS: readonly EditorSection[] = [
  { id: "payment", title: "Payment", roots: ["partPercent", "packagePartPercent", "holdMinutes", "freeCancelHours"] },
  { id: "times", title: "Dates and times", roots: ["minLeadMinutes", "maxAdvanceDays", "defaultPickupHour", "serviceHours", "airportFreeWait"] },
];

const NAMES: Record<string, string> = {
  partPercent: "Part payment (cabs)", packagePartPercent: "Part payment (packages)", holdMinutes: "Hold", freeCancelHours: "Free cancellation",
  minLeadMinutes: "Notice", maxAdvanceDays: "Days ahead", defaultPickupHour: "Default hour", serviceHours: "Service hours", airportFreeWait: "Free waiting",
  dropNote: "Drop note", notices: "Notice", sections: "Terms",
};

/** What the editors of both records share. */
export function recordProps(name: "settings" | "terms", initial: AdminFareRecord<unknown>) {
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

export function BookingSettingsEditor({ initial, canEdit }: { initial: AdminFareRecord<unknown>; canEdit: boolean }) {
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
        </>
      )}
    </ContentEditor>
  );
}
