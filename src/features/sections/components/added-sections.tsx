import { placeAdded, type Placed, type Slots } from "@/content/sections/placement";
import type { AddedContent, AddedSection } from "@/content/sections/schema";
import { resolveSitePath } from "@/content/routes";
import { liveLinkTest } from "@/features/links/server/live-links";
import type { LinkType } from "@/features/links/link-page.types";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { Inline } from "@/features/tours/components/content-blocks";
import { TourCard } from "@/features/tours/components/tour-card";
import { BlurImage as Image } from "@/ui/blur-image";
import { ArrowRightIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { LEAF } from "@/ui/shape";
import { cardsOf } from "../server/page-cards";

/** What a card is, said on it when its row mixes kinds. A list page's title says it already. */
const KIND: Partial<Record<LinkType, string>> = { Tour: "Tour", Experience: "Experience", Destination: "Destination", Attraction: "Attraction", Cab: "Cab", "Taxi package": "Taxi package", Guide: "Guide", Place: "Guide", Blog: "Blog" };

const hasText = (s: AddedContent) => s.text.some((b) => (b.type === "p" ? b.content : b.items.flat()).some((r) => r.text.trim()));

/**
 * The added sections of one gap (client request, 30 Dec 2026). `className`: the space round them, which depends on
 * the page's sections beside the gap. Hidden, empty, or with no live card left: nothing shows.
 */
export async function AddedSections({ placed, className = "", narrow }: { placed: readonly Placed[]; className?: string; narrow?: boolean }) {
  const views = (await Promise.all(placed.map((p) => addedView(p.section, { index: p.index, narrow })))).filter(Boolean);
  if (!views.length) return null;
  return <div className={`flex flex-col gap-12 md:gap-16 ${className}`}>{views}</div>;
}

/** For a column beside something else (a tour's price ticket): as wide as the column on a computer, to the screen's edges on a phone. */
export const IN_COLUMN = "min-w-0 max-lg:-mx-(--gutter-x) lg:[--gutter-x:0px]";
/** Inside a `wrap`: back out to the page's edges. */
export const FULL_WIDTH = "-mx-[max(var(--gutter-x),env(safe-area-inset-left,0px))]";

/** A page's gaps: `gap("overview")` draws what staff added after that section. `className`: the space round it, unless the gap has its own. */
export function gapsOf(added: readonly AddedSection[] | undefined, slots: Slots, { className: usual, narrow }: { className?: string; narrow?: boolean } = {}) {
  const placed = placeAdded(added ?? [], slots);
  return function gap(slot: string, className = usual) {
    const here = placed.get(slot) ?? [];
    return here.length ? <AddedSections placed={here} className={className} narrow={narrow} /> : null;
  };
}

/**
 * One section, or null when it shows nothing. `narrow`: text in the middle column, for pages whose own text
 * is there (cab pages). `index`: its place in the admin's list, none inside an article.
 */
export async function addedView(section: AddedContent, { index, narrow = false }: { index?: number; narrow?: boolean } = {}) {
  if (!section.show) return null;
  const titleId = `added-${section.id}`;
  if (section.kind === "cards") {
    const cards = await cardsOf(section.cards);
    if (!cards.length) return null;
    const mixed = new Set(cards.map((c) => c.type)).size > 1;
    return (
      <PhotoTextScope key={section.id} data={cards}>
        {/* data-added: its place in the admin's list, for the live preview to find it. */}
        <section aria-labelledby={titleId} data-added={index} className="scroll-mt-28">
          <Rail label={section.title} heading={{ id: titleId, title: section.title }}>
            {cards.map(({ type, ...card }) => (
              <TourCard key={card.href} tour={mixed && KIND[type] ? { ...card, kind: KIND[type] } : card} layout="rail" sizes="(min-width: 640px) 256px, 62vw" />
            ))}
          </Rail>
        </section>
      </PhotoTextScope>
    );
  }

  const { photo, button } = section;
  if (!hasText(section) && !photo) return null;
  const live = button ? (await liveLinkTest())(button.href) : false;
  return (
    <PhotoTextScope key={section.id} data={photo ?? null}>
      <section aria-labelledby={titleId} data-added={index} className="wrap scroll-mt-28">
        <div className={`${photo ? "grid items-center gap-8 md:grid-cols-2 md:gap-12" : ""} ${narrow ? `mx-auto w-full ${photo ? "max-w-[68rem]" : "max-w-[46rem]"}` : ""}`}>
          <div className="flex min-w-0 flex-col items-start gap-5">
            <h2 id={titleId} className="font-display text-title font-bold tracking-[-0.03em]">
              {section.title}
            </h2>
            {section.text.map((b, i) =>
              b.type === "p" ? (
                b.content.some((r) => r.text.trim()) ? (
                  <p key={i} className="max-w-[68ch] text-[1.0625rem] leading-relaxed text-moss">
                    <Inline runs={b.content} />
                  </p>
                ) : null
              ) : (
                <TextList key={i} ordered={b.ordered}>
                  {b.items.map((item, j) => (
                    <li key={j}>
                      <Inline runs={item} />
                    </li>
                  ))}
                </TextList>
              ),
            )}
            {button && live ? (
              <a href={resolveSitePath(button.href)} className="group inline-flex items-center gap-3 rounded-full bg-mandarin py-2 pr-2 pl-5 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px">
                {button.label}
                <span className="grid size-9 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
                  <ArrowRightIcon />
                </span>
              </a>
            ) : null}
          </div>
          {photo ? (
            <div className={`relative aspect-[4/3] overflow-clip bg-river ${LEAF}`}>
              <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 768px) 46vw, 92vw" className="object-cover" />
            </div>
          ) : null}
        </div>
      </section>
    </PhotoTextScope>
  );
}

function TextList({ ordered, children }: { ordered: boolean; children: React.ReactNode }) {
  const Tag = ordered ? "ol" : "ul";
  return <Tag className={`flex max-w-[68ch] flex-col gap-2 pl-5 text-[1.0625rem] leading-relaxed text-moss marker:text-mandarin ${ordered ? "list-decimal" : "list-disc"}`}>{children}</Tag>;
}
