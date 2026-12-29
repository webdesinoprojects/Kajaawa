/**
 * Link lists inside a page's blocks, however they were saved (client request, 29 Dec 2026):
 * a list of links, or, on many old pages, one paragraph per link. Pure; safe for the browser.
 */
type Run = { text: string; href?: string };

/** One tag. Without `href`: a name in a link list that has no link ("Majuli Honeymoon Tour Packages"). */
export type Tag = { text: string; href?: string };

const written = (runs: Run[]) => runs.filter((r) => r.text.trim());
const onlyLinks = (runs: Run[]) => written(runs).length > 0 && written(runs).every((r) => r.href);
/** Links and short names, no sentence: "Jowai Tour Packages". */
const onlyNames = (runs: Run[]) => written(runs).length > 0 && written(runs).every((r) => r.href || (r.text.trim().length <= 45 && !/[.,:;!?]/.test(r.text)));
const tagsOf = (runs: Run[]): Tag[] => written(runs).map((r) => ({ text: r.text.trim(), ...(r.href && { href: r.href }) }));

/** The tags of a list that is links (a few of its items may be names without one), else null. */
export function linksOfList(items: Run[][]): Tag[] | null {
  const linked = items.filter(onlyLinks).length;
  if (!linked || linked * 2 <= items.length || !items.every(onlyNames)) return null;
  return items.flatMap(tagsOf);
}

/**
 * Many old pages have their link lists as paragraphs, one link each: those that follow one
 * another become one list, so they show as tags too. A name without a link between them
 * joins in. Nothing saved changes.
 */
export function joinLinkParagraphs<B extends { type: string }>(blocks: readonly B[]): B[] {
  const runsAt = (i: number): Run[] | null => {
    const b = blocks[i] as { type: string; content?: Run[] } | undefined;
    return b?.type === "p" && b.content ? b.content : null;
  };
  const isLinks = (i: number) => onlyLinks(runsAt(i) ?? []);
  const out: B[] = [];
  for (let i = 0; i < blocks.length; i++) {
    if (!isLinks(i)) {
      out.push(blocks[i]!);
      continue;
    }
    const tags = tagsOf(runsAt(i)!);
    while (isLinks(i + 1) || (isLinks(i + 2) && onlyNames(runsAt(i + 1) ?? []))) tags.push(...tagsOf(runsAt(++i)!));
    out.push({ type: "list", ordered: false, items: tags.map((t) => [t]) } as unknown as B);
  }
  return out;
}
