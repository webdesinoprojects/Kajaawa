/**
 * The look shared by every content page (18 Dec 2026): green table headings, and link
 * lists as round green tags, as on /meghalaya-tour-packages/, however the links were saved
 * (client request, 29 Dec 2026: the same on every page).
 */
import type { Tag } from "@/content/links/link-blocks";
import { resolveSitePath } from "@/content/routes";

export const TABLE_HEAD = "bg-mandarin/15";
export const TABLE_HEAD_CELL = "text-river-deep";

/**
 * Many old tables have no heading rows: their first row ("Name / Location / Price") is
 * the heading, so it is shown as one. Single-cell note tables stay as they are.
 */
export function splitHead<C extends object>(head: C[][], rows: C[][]): { head: C[][]; rows: C[][] } {
  const [first, ...rest] = rows;
  if (head.length || !first || !rest.length || first.length < 2 || first.some((c) => "image" in c && c.image)) return { head, rows };
  return { head: [first], rows: rest };
}

export function LinkChips({ links, className }: { links: Tag[]; className: string }) {
  return (
    <ul className={`${className} flex flex-wrap gap-2`}>
      {links.map((l, i) => (
        <li key={`${l.href ?? l.text}|${i}`}>
          {l.href ? (
            <a
              href={resolveSitePath(l.href)}
              className="inline-block rounded-full border border-mandarin/30 bg-mandarin/12 px-3.5 py-1.5 text-[0.92rem] font-medium text-river-deep transition-colors hover:border-mandarin hover:bg-mandarin/20"
            >
              {l.text}
            </a>
          ) : (
            <span className="inline-block rounded-full border border-ink/12 px-3.5 py-1.5 text-[0.92rem] text-moss">{l.text}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
