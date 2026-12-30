/**
 * An article's blocks seen as sections: a heading with everything under it, up to the next
 * heading (client request, 29 Dec 2026). The blocks stay one flat list, as saved; this only
 * finds the sections in it and moves them. Pure.
 */
import { isTextBlock } from "./article-text";

export type ArticleBlock = { type: string } & Record<string, unknown>;

/** Part of a section: a run of text blocks edited together, or one other block. */
export type Part = { text: boolean; start: number; end: number };

export type Section = {
  /** Position of its heading; -1 for the text before the first heading. */
  heading: number;
  start: number;
  /** Just after its last block (its sub-sections not included). */
  end: number;
  /** 2, 3 or 4; 0 for the text before the first heading. */
  level: number;
  /** How many bigger headings it is under, for the indent. */
  depth: number;
  parts: Part[];
  /** An added section (cards, or text with a photo): one block on its own, under no heading. */
  added?: true;
};

export function sectionsOf(blocks: readonly ArticleBlock[]): Section[] {
  const sections: Section[] = [];
  const above: number[] = [];
  blocks.forEach((b, i) => {
    if (b.type === "heading") {
      const level = Number(b.level) || 2;
      while (above.length && above.at(-1)! >= level) above.pop();
      sections.push({ heading: i, start: i, end: i + 1, level, depth: above.length, parts: [] });
      above.push(level);
      return;
    }
    if (b.type === "added") {
      above.length = 0;
      sections.push({ heading: -1, start: i, end: i + 1, level: 2, depth: 0, parts: [], added: true });
      return;
    }
    // Anything after an added section without a heading of its own.
    if (sections.at(-1)?.added) sections.push({ heading: -1, start: i, end: i, level: 2, depth: 0, parts: [] });
    if (!sections.length) sections.push({ heading: -1, start: 0, end: 0, level: 0, depth: 0, parts: [] });
    const s = sections.at(-1)!;
    const last = s.parts.at(-1);
    const text = isTextBlock(b);
    if (text && last?.text) last.end = i + 1;
    else s.parts.push({ text, start: i, end: i + 1 });
    s.end = i + 1;
  });
  return sections;
}

/** Just after a section's last sub-section (as section numbers). */
export function endOfSubs(sections: readonly Section[], at: number): number {
  const { level, added } = sections[at]!;
  let end = at + 1;
  if (added) return end;
  if (level > 0) while (end < sections.length && sections[end]!.level > level) end++;
  return end;
}

/**
 * Where a section goes when moved one place with its sub-sections: before or after its
 * neighbour of the same size; a first or last sub-section moves out of its main one. The section
 * number it lands in front of, or null when it can't go further.
 */
export function moveTarget(sections: readonly Section[], at: number, direction: "up" | "down"): number | null {
  const { level } = sections[at]!;
  const first = sections[0]!.level === 0 ? 1 : 0;
  if (level === 0) return null;
  if (direction === "up") {
    if (at <= first) return null;
    let to = at - 1;
    while (to > first && sections[to]!.level > level) to--;
    return to;
  }
  const next = endOfSubs(sections, at);
  if (next >= sections.length) return null;
  return sections[next]!.level === level ? endOfSubs(sections, next) : next + 1;
}

/** `list` with items start…end moved in front of position `to` (counted before the move). */
export function moveRange<T>(list: readonly T[], start: number, end: number, to: number): T[] {
  const moving = list.slice(start, end);
  const rest = [...list.slice(0, start), ...list.slice(end)];
  rest.splice(to > start ? to - (end - start) : to, 0, ...moving);
  return rest;
}

/** The first words of text block(s), or "" when they are empty. */
function firstWords(blocks: readonly ArticleBlock[]): string {
  for (const b of blocks) {
    const runs = (b.type === "list" ? ((b.items as { text: string }[][]) ?? []).flatMap((item) => [...item, { text: " " }]) : ((b.content as { text: string }[]) ?? []));
    const text = runs.map((r) => r.text).join("").replace(/\s+/g, " ").trim();
    if (text) return text;
  }
  return "";
}

/**
 * What a section without a heading holds, for its closed row (client request, 30 Dec 2026: nobody
 * found the photo in "Text before the first heading"): its first photo, the photo's caption or the
 * text right after it, and the opening words. Nothing is said twice.
 */
export function rowHint(blocks: readonly ArticleBlock[], { parts }: Pick<Section, "parts">): { photo?: string; photoText?: string; opening?: string } {
  const words = (p: Part | undefined) => (p?.text ? firstWords(blocks.slice(p.start, p.end)) : "");
  const opening = parts.map(words).find(Boolean) ?? "";
  const at = parts.findIndex((p) => !p.text && blocks[p.start]!.type === "image" && blocks[p.start]!.src);
  const image = at < 0 ? undefined : blocks[parts[at]!.start]!;
  const photoText = image ? String(image.caption ?? "").trim() || words(parts[at + 1]) : "";
  return { ...(image && { photo: String(image.src) }), ...(photoText && photoText !== opening && { photoText }), ...(opening && { opening }) };
}
