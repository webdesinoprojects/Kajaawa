"use client";

/**
 * The cab booking form's options: the drop-downs and texts of the "Send Query" form, and
 * what the cab enquiry check accepts (`POST /api/cab-enquiry/` refuses any value that
 * isn't in these lists). One record, always live: saved with the shared editor frame in
 * its single-record mode.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { cabFormSchema, type CabForm } from "@/content/cabs/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { Lines, NumberField, Row, Text } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "../../cab-pages-admin.schema";
import type { AdminCabForm } from "../../cab-pages-admin.types";

const SECTIONS: readonly EditorSection[] = [
  { id: "places", title: "Pickup and drop", roots: ["pickup", "drop"] },
  { id: "time", title: "Pickup times", roots: ["time"] },
  { id: "vehicle", title: "Vehicles", roots: ["vehicle"] },
  { id: "phone", title: "Phone codes", roots: ["countryCodes"] },
  { id: "texts", title: "Texts", roots: ["placeholders", "submitLabel", "honeypotLabel"] },
  { id: "dates", title: "Dates", roots: ["dateRule"] },
];

const NAMES: Record<string, string> = {
  pickup: "Pickup", drop: "Drop", time: "Times", vehicle: "Vehicles", options: "Option", placeholder: "Empty text",
  countryCodes: "Phone code", placeholders: "Empty texts", submitLabel: "Button text", dateRule: "Dates",
  minDaysFromToday: "Earliest day", maxYearsAhead: "Latest year",
};

const check = (data: CabForm) => {
  const parsed = cabFormSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

const OPTIONS_HINT = "Each option once. An enquiry with a value that isn't in the list is refused; enquiries already received keep theirs.";

export function CabFormEditor({ initial, canEdit }: { initial: AdminCabForm; canEdit: boolean }) {
  return (
    <ContentEditor<CabForm>
      bodyKey="content"
      api={`${ADMIN_API}/cab-settings/form/`}
      adminPath={ADMIN_PATHS.cabPages}
      publicPath={null}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
    >
      {() => (
        <>
          <EditorSectionCard id="places" title="Pickup and drop" text="The places a cab can start from and go to.">
            <Text path={["pickup", "placeholder"]} label="Pickup: empty text" />
            <Text path={["drop", "placeholder"]} label="Drop: empty text" />
            <Lines path={["pickup", "options"]} label="Pickup places" rows={8} hint={OPTIONS_HINT} />
            <Lines path={["drop", "options"]} label="Drop places" rows={8} hint={OPTIONS_HINT} />
          </EditorSectionCard>

          <EditorSectionCard id="time" title="Pickup times" text="India time.">
            <Text path={["time", "placeholder"]} label="Empty text" />
            <Lines path={["time", "options"]} label="Times" rows={10} hint={`Written like “08:15 AM” (8 characters at most). ${OPTIONS_HINT}`} />
          </EditorSectionCard>

          <EditorSectionCard id="vehicle" title="Vehicles">
            <Text path={["vehicle", "placeholder"]} label="Empty text" />
            <Lines path={["vehicle", "options"]} label="Vehicle types" rows={6} hint={OPTIONS_HINT} />
          </EditorSectionCard>

          <EditorSectionCard id="phone" title="Phone codes">
            <Lines path={["countryCodes"]} label="Country codes" rows={6} hint="Like +91. The first one is chosen at the start." />
          </EditorSectionCard>

          <EditorSectionCard id="texts" title="Texts" text="Shown inside the empty boxes and on the button.">
            <Row>
              <Text path={["placeholders", "name"]} label="Name box" />
              <Text path={["placeholders", "email"]} label="Email box" />
            </Row>
            <Row>
              <Text path={["placeholders", "phone"]} label="Phone box" />
              <Text path={["placeholders", "date"]} label="Date box" />
            </Row>
            <Text path={["submitLabel"]} label="Button text" />
          </EditorSectionCard>

          <EditorSectionCard id="dates" title="Dates" text="Which pickup days can be chosen.">
            <NumberField path={["dateRule", "minDaysFromToday"]} label="Earliest day (days from today)" hint="0 = today." />
            <NumberField path={["dateRule", "maxYearsAhead"]} label="Latest (years ahead)" hint="1 to 5." />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}
