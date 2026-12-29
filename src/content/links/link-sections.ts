/**
 * The link sections at the end of a cab page, the /cars/ page and the old-site pages ("Our Tour
 * Packages", "Our Cab Services"…): each a heading and its links, in order, edited in the page's own
 * Links section (client request, 29 Dec 2026). They used to be heading and link blocks at the
 * end of the page's blocks; a page not saved since still has them there and shows them from
 * there. Safe for the browser.
 */
import { z } from "zod";
import { joinLinkParagraphs, linksOfList } from "./link-blocks";

const linkItem = z.object({
  label: z.string().trim().min(1, "Type the link's name.").max(200, "At most 200 characters."),
  /** Picked by search. Empty: a name from the old site that never had a link; it shows as a plain label. */
  href: z.string().max(2000).refine((href) => href === "" || /^(?:\/|#|https?:\/\/|mailto:|tel:)/i.test(href), "Pick the page this link opens."),
});
export type LinkItem = z.infer<typeof linkItem>;

export const linkSectionsSchema = z
  .array(z.object({ title: z.string().trim().min(1, "Type the heading.").max(200, "At most 200 characters."), links: z.array(linkItem).max(100, "At most 100 links.") }))
  .max(30, "At most 30 link sections.");
export type LinkSection = z.infer<typeof linkSectionsSchema>[number];

type Block = { type: string };
type AnyBlock = Block & { text?: string; title?: string; items?: unknown };

/** This site's own full addresses as paths, like the ones the search picks. */
const ownPath = (href: string) => href.replace(/^https?:\/\/(?:www\.)?kajaawa\.com(?=\/)/i, "");

/** The links of a block that is a link list, else null. */
function linksOf(block: AnyBlock | undefined): LinkItem[] | null {
  if (block?.type === "links") return (block.items as { label: string; href: string }[]).map((l) => ({ label: l.label, href: ownPath(l.href) }));
  if (block?.type !== "list") return null;
  const tags = linksOfList(block.items as { text: string; href?: string }[][]);
  // A link left at "https://" (the old Link button's start) never opened anything.
  return tags && tags.map((t) => ({ label: t.text, href: /^https?:\/\/$/i.test(t.href ?? "") ? "" : ownPath(t.href ?? "") }));
}

/**
 * For the editor of a page saved before the Links section existed: takes the headings with
 * links at the very end off the blocks and gives them as sections. Links in the middle of
 * the article stay there.
 */
export function splitLinkSections<B extends Block>(blocks: readonly B[]): { blocks: B[]; sections: LinkSection[] } {
  const rest = joinLinkParagraphs(blocks);
  const sections: LinkSection[] = [];
  for (;;) {
    const last = rest.at(-1) as AnyBlock | undefined;
    const links = linksOf(last);
    if (!links) break;
    const before = rest.at(-2) as AnyBlock | undefined;
    const own = last?.type === "links" ? last.title?.trim() : "";
    const title = own || (before?.type === "heading" ? before.text?.trim() : "");
    if (!title) break;
    rest.length -= own ? 1 : 2;
    sections.unshift({ title, links });
  }
  // Nothing moved: the blocks exactly as saved.
  return sections.length ? { blocks: unjoin(blocks, rest), sections } : { blocks: [...blocks], sections };
}

/** The saved blocks up to where the sections began, so link paragraphs in the article aren't rewritten. */
function unjoin<B extends Block>(saved: readonly B[], rest: readonly B[]): B[] {
  let n = saved.length;
  while (n > 0 && joinLinkParagraphs(saved.slice(0, n)).length > rest.length) n--;
  return saved.slice(0, n);
}
