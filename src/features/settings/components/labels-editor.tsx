"use client";

/**
 * Admin → Labels (admins only): the shared list of labels ("Popular", "Recommended",
 * "New tours"…) that tours, experiences and attractions tick, and that each destination
 * section picks from. Renaming a label changes it everywhere; deleting one takes it off
 * every item, and sections that used it show Popular.
 */
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { labelsSchema, POPULAR, type Label, type LabelsSettings } from "@/content/labels/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { List, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { LabelItem } from "../label-items.types";
import type { AdminSetting } from "../settings-admin.types";
import { LabelItems } from "./label-items";

const SECTIONS: readonly EditorSection[] = [{ id: "labels", title: "Labels", roots: ["labels"] }];
const NAMES: Record<string, string> = { labels: "Label", name: "Name", badge: "Badge", id: "Id" };

const check = (data: LabelsSettings) => {
  const parsed = labelsSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function LabelsEditor({ initial, items: initialItems }: { initial: AdminSetting<LabelsSettings>; items: LabelItem[] }) {
  // Every tour and experience with its labels; the popups on each label change them.
  const [items, setItems] = useState(initialItems);
  const changed = (list: LabelItem[]) => setItems((current) => current.map((i) => list.find((c) => c.kind === i.kind && c.slug === i.slug) ?? i));
  return (
    <ContentEditor<LabelsSettings>
      bodyKey="content"
      api={`${ADMIN_API}/settings/labels/`}
      adminPath={ADMIN_PATHS.labels}
      publicPath={() => "/tours/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit
      sections={SECTIONS}
      names={NAMES}
    >
      {() => (
        <EditorSectionCard
          id="labels"
          title="Labels"
          text={
            <p>
              Give a label to many tours and experiences at once with “Choose tours &amp; experiences” on the label (or tick it in a tour&apos;s or experience&apos;s own editor; for an attraction, in the
              destination editor → Attractions tab). Each destination section (“Top tours”, “Top attractions”, “Top things to do”) shows the items with the label chosen for it in that
              destination&apos;s editor, and is titled after the label unless you type a title there. Renaming a label changes it everywhere. Deleting one takes it off every item, and sections
              that used it show Popular. Popular can&apos;t be deleted.
            </p>
          }
        >
          <List
            path={["labels"]}
            label="Labels"
            make={() => ({ name: "", badge: false }) as unknown as Label}
            addLabel="Add label"
            title={(l: Label) => `${l.name || "New label"}${l.badge ? " · shown as badge" : ""}${l.id === POPULAR ? " · can't be deleted" : ""}`}
          >
            {(p) => (
              <>
                <Text path={[...p, "name"]} label="Name" wide maxLength={40} hint="e.g. “Recommended” or “New tours”. Shown in the editors, and on cards when the badge is on." />
                <Toggle path={[...p, "badge"]} label="Show as a badge on cards" hint="A small pill on the photo of every tour, experience or attraction card that has this label. Leave off for labels that only choose what goes in a section." />
                <LabelItems path={p} items={items} onChanged={changed} />
              </>
            )}
          </List>
        </EditorSectionCard>
      )}
    </ContentEditor>
  );
}
