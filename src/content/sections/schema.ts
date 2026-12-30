/**
 * Sections staff add between a page's own sections (client request, 30 Dec 2026): a row of cards
 * for any pages of the site, or text with a photo. The same on every kind of page; on the home page
 * first. Where one shows is `after`: the page section it follows (placement.ts).
 */
import { z } from "zod";
import { inlineRun } from "@/content/cabs/inline-run";
import { GALLERY_PHOTO_ADDRESS, GALLERY_PHOTO_MESSAGE } from "@/ui/upload-photos";

export const MAX_ADDED_SECTIONS = 10;
export const MAX_ADDED_CARDS = 24;

const key = z.string().max(80).regex(/^[a-z0-9-]+$/);
/** A page of this site. */
const sitePath = z.string().max(160).regex(/^\/(?!\/)[a-z0-9/-]*$/, "Pick a page.");

const fields = {
  id: key,
  /** Off: kept in the admin, not on the website. */
  show: z.boolean().default(true),
  kind: z.enum(["cards", "text"]).default("cards"),
  title: z.string().trim().min(1, "Type the heading.").max(120, "At most 120 characters."),
  /** "cards": the pages, in order; each card's title, photo and price are the page's own. A page that isn't live has no card. */
  cards: z.array(sitePath).max(MAX_ADDED_CARDS, `At most ${MAX_ADDED_CARDS} cards.`).default([]),
  /** "text": paragraphs and lists, with an optional photo and button. */
  text: z
    .array(z.discriminatedUnion("type", [z.object({ type: z.literal("p"), content: z.array(inlineRun) }), z.object({ type: z.literal("list"), ordered: z.boolean(), items: z.array(z.array(inlineRun)) })]))
    .max(60)
    .default([]),
  photo: z.object({ src: z.string().max(500).regex(GALLERY_PHOTO_ADDRESS, GALLERY_PHOTO_MESSAGE), alt: z.string().max(300).default("") }).optional(),
  button: z.object({ label: z.string().trim().min(1, "Type the button text.").max(40, "At most 40 characters."), href: sitePath }).optional(),
};

export const addedSectionSchema = z.object({
  ...fields,
  /** The section of the page it comes after. */
  after: key,
});
/** One inside an article, between two headings: a block of it, so it moves and is saved with the article. */
export const addedBlockSchema = z.object({ type: z.literal("added"), ...fields });
/** An article's own limit of added sections, for a page schema's superRefine. */
export function checkAddedBlocks(blocks: readonly { type: string }[], ctx: z.RefinementCtx): void {
  const added = blocks.flatMap((b, i) => (b.type === "added" ? [i] : []));
  if (added.length > MAX_ADDED_SECTIONS) ctx.addIssue({ code: "custom", path: ["blocks", added.at(-1)!, "title"], message: `At most ${MAX_ADDED_SECTIONS} added sections in the article.` });
}
/** What both have in common: all but where they are. */
export type AddedContent = Omit<z.infer<typeof addedSectionSchema>, "after">;
export type AddedSection = z.infer<typeof addedSectionSchema>;

export const addedSectionsSchema = z
  .array(addedSectionSchema)
  .max(MAX_ADDED_SECTIONS, `At most ${MAX_ADDED_SECTIONS} added sections.`)
  .refine((list) => new Set(list.map((s) => s.id)).size === list.length, "Two added sections have the same id.")
  .default([]);
