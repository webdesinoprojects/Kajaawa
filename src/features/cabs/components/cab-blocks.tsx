import { BlurImage as Image } from "@/ui/blur-image";
import type { CabBlock, CabTableCell } from "@/content/cabs/schema";
import { resolveSitePath } from "@/content/routes";
import { shortDuration } from "@/content/tours/slugs";
import { liveTourCardsBySlug, type TourListCard } from "@/features/tours/server/tours.service";
import { Inline } from "@/features/tours/components/content-blocks";
import { joinLinkParagraphs, linksOfList } from "@/content/links/link-blocks";
import { LinkChips, splitHead, TABLE_HEAD, TABLE_HEAD_CELL } from "@/features/pages/components/page-look";
import { addedView } from "@/features/sections/components/added-sections";
import { TourCard } from "@/features/tours/components/tour-card";
import { ChevronDownIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { LEAF } from "@/ui/shape";
import { PhotoCaption } from "@/ui/photo-text";

/**
 * Renders a cab page's article in reading order. Text-only React nodes — no raw
 * HTML — and every link went through the sync whitelist + route resolver.
 * Prose sits in a readable column; tables, rails and cards may run wider.
 */
export async function CabBlocks({ blocks }: { blocks: CabBlock[] }) {
  const shown = await withLiveTours(joinLinkParagraphs(blocks));
  const views: React.ReactNode[] = [];
  let prev: ShownBlock | null = null;
  for (let i = 0; i < shown.length; i++) {
    const block = shown[i]!;
    if (block.type === "added") {
      // As wide as the page, like the tour cards; one with nothing to show leaves no gap.
      const view = await addedView(block, { narrow: true });
      if (!view) continue;
      views.push(
        <div key={i} className={`${BLEED} ${prev ? "mt-12 md:mt-14" : ""}`}>
          {view}
        </div>,
      );
      prev = block;
      continue;
    }
    const next = shown[i + 1];
    const space = prev ? spaceBefore(prev, block) : "";
    // A photo and the paragraph (or list) right after it sit side by side (client decision, 17 Dec 2026).
    if (block.type === "image" && next && (next.type === "p" || next.type === "list")) {
      views.push(
        <div key={i} className={space}>
          <PhotoWithText image={block} text={next} />
        </div>,
      );
      prev = next;
      i++;
    } else {
      views.push(
        <div key={i} className={space}>
          <BlockView block={block} />
        </div>,
      );
      prev = block;
    }
  }
  return <div className="flex flex-col">{views}</div>;
}

/** Blocks that stand apart from the text: tables, photos, cards, link lists, FAQs. */
const isBox = (b: ShownBlock) => !["heading", "p", "list"].includes(b.type);

/**
 * The space above a block, by what comes before it (client request, 20 Dec 2026: the gaps were
 * uneven). One rhythm on every cab page: 48px above a main heading; 32px above a sub-heading
 * (16px right under a heading); a heading's text 12px under it; 16px between paragraphs and
 * lists; 24px around tables, photos and cards.
 */
function spaceBefore(prev: ShownBlock, block: ShownBlock): string {
  if (prev.type === "added") return "mt-12 md:mt-14";
  if (block.type === "heading") {
    if (prev.type === "heading") return "mt-4";
    return block.level <= 2 ? "mt-12" : block.level === 3 ? "mt-8" : "mt-6";
  }
  if (prev.type === "heading") return isBox(block) ? "mt-4" : "mt-3";
  if (isBox(block) || isBox(prev)) return "mt-6";
  return "mt-4";
}

/**
 * A photo in the article's text: small, on the right of the paragraph that follows it with the
 * text wrapping round it on computers; full width above the paragraph on phones (it was as wide
 * as the whole article, 17 Dec 2026).
 */
function PhotoWithText({ image, text }: { image: Extract<ShownBlock, { type: "image" }>; text: ShownBlock }) {
  return (
    <div className={`${PROSE} flow-root`}>
      <figure className="mb-4 flex flex-col gap-2 md:float-right md:mb-2 md:ml-7 md:w-[16rem]">
        <div className={`relative aspect-[4/3] overflow-clip bg-river ${LEAF}`}>
          <Image src={image.src} alt={image.alt} fill sizes="(min-width: 768px) 256px, 100vw" className="object-cover" />
        </div>
        <PhotoCaption src={image.src} caption={image.caption} className="label text-moss" />
      </figure>
      <BlockView block={text} />
    </div>
  );
}

/** A block as shown: a tour rail carries its published tours' cards. */
type ShownBlock = Exclude<CabBlock, { type: "tours" }> | { type: "tourCards"; title?: string; cards: TourListCard[] };

/**
 * Tour rails show each tour's own title, photo, duration ("10D/9N") and price; the
 * cab page only picks which tours. Tours that aren't published are left out, and a
 * rail with none left is hidden.
 */
async function withLiveTours(blocks: CabBlock[]): Promise<ShownBlock[]> {
  if (!blocks.some((b) => b.type === "tours")) return blocks as ShownBlock[];
  const live = await liveTourCardsBySlug();
  return blocks.flatMap<ShownBlock>((block) => {
    if (block.type !== "tours") return [block];
    const cards = block.slugs.flatMap((slug) => live.get(slug) ?? []);
    return cards.length ? [{ type: "tourCards", ...(block.title !== undefined && { title: block.title }), cards }] : [];
  });
}

/** Out of the article's side padding, to the page's edges. */
export const BLEED = "-mx-[max(var(--gutter-x),env(safe-area-inset-left,0px))]";
const PROSE = "mx-auto w-full max-w-[46rem]";
const WIDE = "mx-auto w-full max-w-[68rem]";

function BlockView({ block }: { block: ShownBlock }) {
  switch (block.type) {
    case "heading": {
      if (block.level <= 2)
        return (
          <h2 data-motion="lines" className={`${PROSE} font-display text-title font-semibold tracking-[-0.02em]`}>
            {block.text}
          </h2>
        );
      if (block.level === 3)
        return <h3 className={`${PROSE} font-display text-[1.4rem] leading-tight font-semibold tracking-[-0.01em]`}>{block.text}</h3>;
      return <h4 className={`${PROSE} font-display text-[1.15rem] font-semibold`}>{block.text}</h4>;
    }
    case "p":
      return (
        <p className={`${PROSE} text-[1.0625rem] leading-relaxed text-moss`}>
          <Inline runs={block.content} />
        </p>
      );
    case "list": {
      const links = linksOfList(block.items);
      if (links) return <LinkChips links={links} className={PROSE} />;
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className={`${PROSE} flex flex-col gap-2`}>
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3 text-[1.0625rem] leading-relaxed text-moss">
              {block.ordered ? (
                <span className="mt-0.5 font-mono text-[0.85rem] text-mandarin tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              ) : (
                <span aria-hidden="true" className="mt-[0.65em] size-1.5 shrink-0 rotate-45 bg-mandarin" />
              )}
              <span className="min-w-0">
                <Inline runs={item} />
              </span>
            </li>
          ))}
        </List>
      );
    }
    case "table":
      return <CabTable caption={block.caption} head={block.head} rows={block.rows} />;
    case "image":
      // A photo with no paragraph after it (see PhotoWithText): kept to a moderate width.
      return (
        <figure className={`${PROSE} flex flex-col gap-3`}>
          <div className={`relative aspect-[16/9] overflow-clip bg-river ${LEAF}`}>
            <Image src={block.src} alt={block.alt} fill sizes="(min-width: 768px) 736px, 100vw" className="object-cover" />
          </div>
          <PhotoCaption src={block.src} caption={block.caption} className="label text-moss" />
        </figure>
      );
    case "faq":
      return (
        <div className={`${PROSE} flex flex-col`}>
          {block.items.map((item, i) => (
            <details key={i} name="cab-faq" className="group border-b border-ink/10 py-1 first:border-t">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-4 font-display text-[1.1rem] font-semibold [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <ChevronDownIcon className="mt-1 shrink-0 text-xl text-mandarin transition-transform duration-300 group-open:rotate-180" />
              </summary>
              <p className="pb-5 text-[1rem] leading-relaxed text-moss">
                <Inline runs={item.answer} />
              </p>
            </details>
          ))}
        </div>
      );
    case "links":
      // The same tags as every other link list (client request, 29 Dec 2026).
      return (
        <div className="flex flex-col gap-4">
          {block.title ? <h2 className={`${PROSE} font-display text-title font-semibold tracking-[-0.02em]`}>{block.title}</h2> : null}
          <LinkChips links={block.items.map((l) => ({ text: l.label, href: l.href }))} className={PROSE} />
        </div>
      );
    case "tourCards":
      return (
        <div className="-mx-[max(var(--gutter-x),env(safe-area-inset-left,0px))] flex flex-col gap-6">
          {block.title ? (
            <div className="wrap">
              <h2 className={`${WIDE} font-display text-title font-semibold tracking-[-0.02em]`}>{block.title}</h2>
            </div>
          ) : null}
          <Rail label={block.title ?? "Tour packages"}>
            {block.cards.map((card) => (
              <TourCard
                key={card.slug}
                layout="rail"
                compact
                sizes="(min-width: 640px) 208px, 46vw"
                tour={{
                  title: card.title,
                  href: resolveSitePath(card.href),
                  image: card.image,
                  ...(card.duration && { duration: shortDuration(card.duration) }),
                  ...(card.price && { price: card.price.amount, priceLabel: "", priceUnit: "" }),
                }}
              />
            ))}
          </Rail>
        </div>
      );
    case "routes":
      return (
        <div className={`${WIDE} grid gap-4 md:grid-cols-2 lg:grid-cols-3`}>
          {block.columns.map((col) => (
            <div key={col.title} className="flex flex-col gap-4 rounded-tl-[1.75rem] rounded-br-[1.75rem] bg-cloud p-5">
              <p className="label text-mandarin">{col.title}</p>
              <ol className="relative flex flex-col gap-2.5 border-l border-dashed border-ink/25 pl-5">
                {col.stops.map((stop) => (
                  <li key={stop} className="relative text-[0.98rem]">
                    <span aria-hidden="true" className="absolute top-[0.55em] -left-[1.47rem] size-2 rounded-full bg-river" />
                    {stop}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      );
    case "added":
      return null; // drawn by CabBlocks
    case "trips":
      return (
        <div className={`${WIDE} grid gap-4 lg:grid-cols-3`}>
          {block.items.map((trip) => (
            <article key={trip.title} className="flex flex-col gap-5 rounded-tl-[2rem] rounded-br-[2rem] bg-ink p-6 text-fog">
              <div className="flex items-start gap-4">
                <span className="font-mono text-[0.85rem] text-mandarin tabular-nums">{trip.number}</span>
                <div className="flex flex-col gap-1">
                  <h3 className="font-display text-[1.35rem] leading-tight font-semibold">{trip.title}</h3>
                  <span className="label text-jade">{trip.duration}</span>
                </div>
              </div>
              <ol className="flex flex-col gap-4 border-l border-white/15 pl-5">
                {trip.days.map((day) => (
                  <li key={day.marker} className="flex flex-col gap-1">
                    <span className="label text-jade">{day.marker}</span>
                    <span className="font-display font-semibold">{day.title}</span>
                    <span className="text-[0.95rem] leading-relaxed text-fog/70">{day.text}</span>
                  </li>
                ))}
              </ol>
              {trip.route ? (
                <p className="mt-auto border-t border-white/15 pt-4 text-[0.95rem] text-fog/80">
                  <strong className="font-semibold text-fog">{trip.route.label}</strong> {trip.route.text}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      );
  }
}

function CabTable({ caption, ...table }: { caption?: string; head: CabTableCell[][]; rows: CabTableCell[][] }) {
  const { head, rows } = splitHead(table.head, table.rows);
  const cell = (c: CabTableCell, i: number, Tag: "th" | "td", scope?: "col") => (
    <Tag
      key={i}
      scope={scope}
      colSpan={c.colSpan}
      rowSpan={c.rowSpan}
      className={Tag === "th" ? `label px-4 py-3 text-left align-bottom ${TABLE_HEAD_CELL}` : "px-4 py-3 align-top text-[0.95rem]"}
    >
      {c.text}
    </Tag>
  );

  return (
    // The text's width (client request, 20 Dec 2026: they ran much wider); many columns scroll on phones.
    <div className={`${PROSE} overflow-x-auto rounded-tl-2xl rounded-br-2xl border border-ink/10`}>
      <table className={`w-full border-collapse ${Math.max(...[...head, ...rows].map((r) => r.length)) > 3 ? "min-w-[34rem]" : "min-w-[20rem]"}`}>
        {caption ? <caption className="bg-ink px-4 py-3 text-left font-display font-semibold text-fog">{caption}</caption> : null}
        {head.length ? (
          <thead className={TABLE_HEAD}>
            {head.map((row, r) => (
              <tr key={r}>{row.map((c, i) => cell(c, i, "th", "col"))}</tr>
            ))}
          </thead>
        ) : null}
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-t border-ink/10 [&>td:not(:first-child)]:font-mono [&>td:not(:first-child)]:text-[0.85rem] [&>td:not(:first-child)]:tabular-nums">
              {row.map((c, i) => cell(c, i, "td"))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
