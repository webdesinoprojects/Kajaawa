import type { ReactNode } from "react";
import { ScrollRow } from "./scroll-row";

export type IconStripItem = {
  icon: ReactNode;
  /** The words, in bold ("No Hidden Charges", "100 km"). */
  text: string;
  /** What the words are, before them ("Distance"). */
  label?: string;
};

/**
 * Short facts with icons in one row (client request, 29 Dec 2026): the taxi pages' labels and a
 * cab page's distance, drive time and starting fare. Up to four share the full width on a
 * computer; when they don't all fit, the row scrolls sideways, on phones too, never onto new lines.
 */
export function IconStrip({ label, items }: { label: string; items: readonly IconStripItem[] }) {
  if (!items.length) return null;
  return (
    <ScrollRow label={label} count={items.length} className="-mx-(--gutter-x) gap-5 px-(--gutter-x) md:mx-0 md:gap-6 md:px-0">
      {items.map((item, i) => (
        <li key={`${item.text}-${i}`} className="flex grow items-center gap-2.5 border-t border-ink/15 py-4 font-semibold lg:min-w-[calc((100%-4.5rem)/4)]">
          <span aria-hidden="true" className="shrink-0 text-[1.15rem] text-mandarin">
            {item.icon}
          </span>
          {item.label ? <span className="font-normal text-moss">{item.label}</span> : null}
          <span>{item.text}</span>
        </li>
      ))}
    </ScrollRow>
  );
}
