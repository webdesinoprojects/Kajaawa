import type { LinkSection } from "@/content/links/link-sections";
import { LinkChips } from "@/features/pages/components/page-look";
import { liveAddressOf } from "../live-address";
import { liveLinkTest } from "../server/live-links";

const PROSE = "mx-auto w-full max-w-[46rem]";

/**
 * A page's link sections, under its article: each heading with its links as round tags (client
 * request, 29 Dec 2026). A link to a page of this site that isn't live is left out, and comes
 * back with the page; a section with nothing left isn't shown.
 */
export async function LinkSections({ sections, className = "" }: { sections: readonly LinkSection[] | undefined; className?: string }) {
  if (!sections?.length) return null;
  const isLive = await liveLinkTest();
  const shown = sections
    .map((s) => ({ title: s.title, links: s.links.filter((l) => liveAddressOf(l.href) === null || isLive(l.href)) }))
    .filter((s) => s.links.some((l) => l.href));
  if (!shown.length) return null;
  return (
    <div id="page-links" className={`flex flex-col gap-12 ${className}`}>
      {shown.map((s, i) => (
        <section key={i} className="flex flex-col gap-4">
          <h2 className={`${PROSE} font-display text-title font-semibold tracking-[-0.02em]`}>{s.title}</h2>
          <LinkChips links={s.links.map((l) => ({ text: l.label, ...(l.href && { href: l.href }) }))} className={PROSE} />
        </section>
      ))}
    </div>
  );
}
