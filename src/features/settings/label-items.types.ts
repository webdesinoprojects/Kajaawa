/** Tours and experiences as the Labels page lists them. Safe for the browser. */
export type LabelItemKind = "tour" | "experience";

export type LabelItem = {
  kind: LabelItemKind;
  slug: string;
  title: string;
  draft: boolean;
  /** Label ids this item carries now. */
  labels: string[];
};
