/**
 * A blog post and the /blog/ page's own text (MOVE_PLAN.md 13.2).
 *
 * A post's body is the Word-style editor's (Tiptap) structured content, not HTML: a
 * tree of known nodes. Anything not listed here is refused, so a pasted script can't
 * be saved, and the site draws every node with its own design
 * (features/blog/components/post-body.tsx).
 *
 * Checked on every save, in the import script, and again on every read.
 */
import { z } from "zod";

export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A site path, a web, mail or phone link, or an anchor. Never "javascript:" and friends. */
const href = z
  .string()
  .max(500)
  .regex(/^(\/(?!\/)|https?:\/\/|mailto:|tel:|#)/i, "Use a page address (/…), or a web, email or phone link.");

/** A photo from the gallery. Other web addresses are refused: the site can't resize them. */
const photoSrc = z
  .string()
  .max(500)
  .regex(/^(\/media\/|https:\/\/res\.cloudinary\.com\/)/, "Choose a photo from the gallery, or use an address starting /media/.");

const mark = z.discriminatedUnion("type", [
  z.object({ type: z.literal("bold") }),
  z.object({ type: z.literal("italic") }),
  z.object({ type: z.literal("link"), attrs: z.object({ href }) }),
]);
export type BlogMark = z.infer<typeof mark>;

const inline = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string().min(1).max(5000), marks: z.array(mark).optional() }),
  z.object({ type: z.literal("hardBreak") }),
]);
export type BlogInline = z.infer<typeof inline>;

type CellAttrs = { colspan?: number; rowspan?: number };
export type BlogCell = { type: "tableCell" | "tableHeader"; attrs?: CellAttrs; content: BlogNode[] };
export type BlogNode =
  | { type: "paragraph"; content?: BlogInline[] }
  | { type: "heading"; attrs: { level: 2 | 3 | 4 }; content?: BlogInline[] }
  | { type: "bulletList" | "orderedList"; content: { type: "listItem"; content: BlogNode[] }[] }
  | { type: "blockquote"; content: BlogNode[] }
  | { type: "horizontalRule" }
  | { type: "image"; attrs: { src: string; alt: string; caption: string } }
  | { type: "tourCard"; attrs: { slug: string } }
  | { type: "table"; content: { type: "tableRow"; content: BlogCell[] }[] };

const span = z.number().int().min(1).max(20).optional();

const node: z.ZodType<BlogNode> = z.lazy(() => {
  const list = z.array(z.object({ type: z.literal("listItem"), content: z.array(node).min(1) })).min(1);
  const cell = z.object({
    type: z.enum(["tableCell", "tableHeader"]),
    attrs: z.object({ colspan: span, rowspan: span }).optional(),
    content: z.array(node),
  });
  return z.discriminatedUnion("type", [
    z.object({ type: z.literal("paragraph"), content: z.array(inline).optional() }),
    z.object({ type: z.literal("heading"), attrs: z.object({ level: z.union([z.literal(2), z.literal(3), z.literal(4)]) }), content: z.array(inline).optional() }),
    z.object({ type: z.literal("bulletList"), content: list }),
    z.object({ type: z.literal("orderedList"), content: list }),
    z.object({ type: z.literal("blockquote"), content: z.array(node).min(1) }),
    z.object({ type: z.literal("horizontalRule") }),
    z.object({ type: z.literal("image"), attrs: z.object({ src: photoSrc, alt: z.string().max(300), caption: z.string().max(300).default("") }) }),
    z.object({ type: z.literal("tourCard"), attrs: z.object({ slug: z.string().regex(BLOG_SLUG_PATTERN).max(120) }) }),
    z.object({ type: z.literal("table"), content: z.array(z.object({ type: z.literal("tableRow"), content: z.array(cell).min(1) })).min(1) }),
  ]);
});

export const blogDocSchema = z.object({ type: z.literal("doc"), content: z.array(node).max(2000) });
export type BlogDoc = z.infer<typeof blogDocSchema>;

/** The tours of every tour card in a body, wherever it sits (a list, a quote, a table). */
export function tourCardSlugs(nodes: BlogNode[]): string[] {
  return nodes.flatMap((n) => {
    if (n.type === "tourCard") return [n.attrs.slug];
    if (n.type === "blockquote") return tourCardSlugs(n.content);
    if (n.type === "bulletList" || n.type === "orderedList") return tourCardSlugs(n.content.flatMap((item) => item.content));
    if (n.type === "table") return tourCardSlugs(n.content.flatMap((row) => row.content.flatMap((cell) => cell.content)));
    return [];
  });
}

/** Both may be left empty: the post's title and summary are used then. */
const seo = z.object({ title: z.string().max(200), description: z.string().max(500) });

export const blogPostSchema = z.object({
  slug: z.string().regex(BLOG_SLUG_PATTERN, "Small letters, numbers and single dashes.").max(120),
  title: z.string().min(1, "Give the post a title.").max(200),
  /** The short text on the post's card, in the feed and in link previews. */
  summary: z.string().min(1, "Write a short summary: it shows on the post's card.").max(500),
  cover: z.object({ src: photoSrc, alt: z.string().max(300) }).nullable(),
  /** A name typed by hand (decision 10.33). */
  author: z.string().min(1, "Type the author's name.").max(80),
  /** The date shown on the post, "YYYY-MM-DD". */
  publishedOn: z.iso.date("Choose the date shown on the post."),
  seo,
  body: blogDocSchema,
  /** "Suggested Tour Packages" under the post, by tour slug; empty shows the first tours of /tours/. */
  tours: z.array(z.string().regex(BLOG_SLUG_PATTERN).max(120)).max(24, "At most 24 tours."),
});
export type BlogPost = z.infer<typeof blogPostSchema>;

/** The /blog/ page's own text, in `content_settings` (key BLOG_INDEX_KEY). */
export const blogIndexSchema = z.object({
  seo,
  title: z.string().min(1).max(200),
  hero: z.object({ src: photoSrc, alt: z.string().max(300) }).nullable(),
  /** Above the posts. */
  intro: blogDocSchema,
  /** Below the posts. */
  outro: blogDocSchema,
});
export type BlogIndex = z.infer<typeof blogIndexSchema>;

export const BLOG_INDEX_KEY = "blog.index";
