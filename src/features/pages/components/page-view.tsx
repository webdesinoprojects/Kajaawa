import { Fragment } from "react";
import { taxiPageBox } from "@/content/cab-booking/taxi-pages";
import type { Page, PageBlock } from "@/content/pages/schema";
import { splitBadges } from "@/content/pages/taxi-badges";
import { resolveSitePath } from "@/content/routes";
import { shortDuration } from "@/content/tours/slugs";
import { PostBody } from "@/features/blog/components/post-body";
import { getContact } from "@/features/settings/server/settings.service";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { TourCard } from "@/features/tours/components/tour-card";
import { liveTourCardsBySlug, type TourListCard } from "@/features/tours/server/tours.service";
import { JsonLd } from "@/ui/json-ld";
import { Rail } from "@/ui/rail";
import { BlockView, CardRail, CarCards, Heading, hiddenPagePaths, isHiddenLinkItem, PACKAGE_LIST, PackageCardItem, PageBadges, PageBlocks, PageHero, pageStructuredData, PROSE } from "./legacy-page-view";
import { ReadMore } from "@/features/experiences/components/read-more";
import { Inline } from "@/features/tours/components/content-blocks";
import { BlurImage as Image } from "@/ui/blur-image";
import { PhotoCaption } from "@/ui/photo-text";
import { PlacePhotos } from "./card-photos";
import { joinLinkParagraphs } from "@/content/links/link-blocks";
import { LinkSections } from "@/features/links/components/link-sections";
import { LinkChips } from "./page-look";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { placeAdded } from "@/content/sections/placement";
import { BLEED } from "@/features/cabs/components/cab-blocks";
import { AddedSections, addedView } from "@/features/sections/components/added-sections";
import { pageSlots } from "../page-slots";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import type { TaxiCabCard } from "@/features/cab-booking/server/fare-engine";
import { PageIntro } from "@/features/cab-booking/components/page-intro";
import { CabOptionRows } from "@/features/cab-booking/components/cab-option-rows";
import { HubReviews } from "@/features/destinations/components/hub-sections";
import type { HubReview } from "@/features/reviews/reviews.types";

/** A block as shown: a tour block carries its published tours' cards. */
type ShownBlock =
  | Exclude<PageBlock, { type: "tours" }>
  | { type: "tourCards"; title?: string; layout: "rail" | "package"; place?: string; cards: TourListCard[] }
  /** A place to visit: its heading, its text and optional photos (reworked pages). */
  | { type: "place"; heading: Extract<PageBlock, { type: "heading" }>; paragraphs: Extract<PageBlock, { type: "p" }>[]; images: Extract<PageBlock, { type: "image" }>[] }
  /** A paragraph made only of links, shown as tags (reworked pages). */
  | { type: "chips"; links: { text: string; href: string }[] }
  /** Taxi pages: the cab cards from Admin → Cab fares, in place of the old vehicle cards (20 Dec 2026), with the old cards' intro. */
  | { type: "cabOptions"; title: string; cards: TaxiCabCard[] }
  /** Taxi pages: the page's opening paragraphs, above the cab cards, with "Read more" (29 Dec 2026). */
  | { type: "intro"; paragraphs: Paragraph[] }
  /** Taxi pages: the old site's reviews, typed as lines of text, shown as review cards (20 Dec 2026). */
  | { type: "reviews"; title?: string; reviews: HubReview[] };

type Paragraph = Extract<PageBlock, { type: "p" }>;
const plainText = (p: Paragraph) => p.content.map((r) => r.text).join("").replace(/\s+/g, " ").trim();

/**
 * A taxi page's blocks, tidied (client request, 20 Dec 2026), so the three taxi pages look alike:
 * - (its labels, "No Hidden Charges"…, were already taken off the top: taxi-badges.ts)
 * - the old hero's leftovers between them and the first heading go: short lines ("Verified local
 *   drivers"), button lines ("Call Now ₹ Get Instant Fare"), lines of phrases split by " · ",
 *   photos. Real paragraphs and tables stay;
 * - the live cab cards open the page, after the page's opening paragraphs
 *   (client request, 29 Dec 2026), under the old cards' heading (its lines move under the cards)
 *   (else the old cards' own title, else the cards' title); the old vehicle cards are left out;
 * - the reviews typed as lines (text, "View Full Review", name, ★★★★★) become review cards;
 * - headings left with nothing under them (the old site's empty "Refund Policy") go;
 * - stray photos (not part of a heading's section) go.
 * Nothing saved changes: the page's text in Admin → Pages is as it was.
 */
function taxiBlocks(blocks: ShownBlock[], cab: { title: string | null; cards: TaxiCabCard[] } | null, fallbackTitle: string | null): ShownBlock[] {
  const firstHeading = blocks.findIndex((b) => b.type === "heading" || b.type === "vehicles");
  const heroEnd = firstHeading < 0 ? blocks.length : firstHeading;
  const isRealText = (p: Paragraph) => {
    const text = plainText(p);
    return text.split(" ").length >= 12 && !text.includes(" · ");
  };
  let out: ShownBlock[] = [
    ...blocks.slice(0, heroEnd).filter((b) => (b.type === "p" ? isRealText(b) : b.type !== "image")),
    ...blocks.slice(heroEnd),
  ];

  // The cab cards first; the old cards' heading and intro go up with them.
  if (cab) {
    const at = out.findIndex((b) => b.type === "vehicles");
    const old = at < 0 ? null : (out[at] as Extract<ShownBlock, { type: "vehicles" }>);
    let title = cab.title || old?.title || "";
    let intro: Paragraph[] = [];
    if (old && !old.title && !title) {
      let h = at - 1;
      while (h >= 0 && out[h]!.type === "p") h--;
      const heading = out[h];
      if (heading?.type === "heading" && heading.level <= 2) {
        title = heading.text;
        intro = out.slice(h + 1, at) as Paragraph[];
        out = [...out.slice(0, h), ...out.slice(at)];
      }
    }
    // Only the heading above the cards; its lines start under them (client, 20 Dec 2026).
    let lead = 0;
    while (out[lead]?.type === "p") lead++;
    const opening = out.slice(0, lead) as Paragraph[];
    out = [...(opening.length ? [{ type: "intro" as const, paragraphs: opening }] : []), { type: "cabOptions", title: title || fallbackTitle || "", cards: cab.cards }, ...intro, ...out.slice(lead).filter((b) => b.type !== "vehicles")];
  }

  // Reviews typed as lines: text, "View Full Review", name, stars.
  const reviewAt = (j: number) => {
    const [text, more, name, stars] = out.slice(j, j + 4);
    return text?.type === "p" && more?.type === "p" && name?.type === "p" && stars?.type === "p" && /^view full review$/i.test(plainText(more)) && /^★{1,5}$/.test(plainText(stars)) && plainText(name).length <= 60;
  };
  const withReviews: ShownBlock[] = [];
  for (let j = 0; j < out.length; j++) {
    if (!reviewAt(j)) {
      withReviews.push(out[j]!);
      continue;
    }
    const reviews: HubReview[] = [];
    for (; reviewAt(j); j += 4) {
      const [text, , name, stars] = out.slice(j, j + 4) as Paragraph[];
      reviews.push({ id: `typed-${j}`, name: plainText(name!), from: "", date: "", rating: plainText(stars!).length, text: plainText(text!) });
    }
    j--;
    // A short line right before them is their title ("Hear From Our Happy Travellers").
    const prev = withReviews.at(-1);
    const title = prev?.type === "p" && plainText(prev).length <= 60 ? plainText(prev) : undefined;
    if (title) withReviews.pop();
    withReviews.push({ type: "reviews", ...(title && { title }), reviews });
  }

  // Headings with nothing under them, and stray photos.
  const level = (b: ShownBlock | undefined) => (b?.type === "heading" ? b.level : b === undefined || b.type === "reviews" ? 0 : null);
  const kept = withReviews.filter((b, j) => {
    if (b.type === "image") return false;
    if (b.type !== "heading") return true;
    // An added section isn't the heading's own text: look past it.
    const next = level(withReviews.slice(j + 1).find((n) => n.type !== "added"));
    return next === null || next > b.level;
  });
  return kept;
}

/**
 * The reworked look (17 Dec 2026): places with their photo beside the text, smaller photos,
 * tables at the text's width, and link lists as tags. Tried on
 * /meghalaya-tour-packages/ first, then given to every package list page and every guide
 * (tourism, places to visit, things to do, and the Guwahati to Shillong route guide), and
 * the taxi pages (client request, 20 Dec 2026).
 */
const REWORKED_CATEGORIES: readonly Page["category"][] = ["package_list", "tourism", "places_to_visit", "things_to_do", "route_guide", "taxi"];
const isReworked = (page: Page) => REWORKED_CATEGORIES.includes(page.category);

/**
 * An old-site page that lives in the database (MOVE_PLAN.md): the same look as the
 * pages still in JSON (legacy-page-view.tsx), whose hero and blocks it shares.
 *
 * Tour cards are built from the tours themselves, read when the page renders, so a
 * tour's new price or photo shows here at once. Unpublished tours are left out, and so
 * are cards and link-list items that point to an unpublished page (decision 10.3); a
 * group with nothing left is hidden.
 */
export async function PageView({ page: saved }: { page: Page }) {
  // The sections staff added between headings (30 Dec 2026), drawn first: one with nothing to show leaves no gap.
  const drawn = new Map<ShownBlock, React.ReactNode>();
  for (const b of saved.blocks) {
    if (b.type !== "added") continue;
    const view = await addedView(b, { narrow: true });
    if (view) drawn.set(b, view);
  }
  const page = { ...saved, blocks: saved.blocks.filter((b) => b.type !== "added" || drawn.has(b)) };
  const [live, hidden] = await Promise.all([liveTourCardsBySlug(), hiddenPagePaths()]);
  const reworked = isReworked(page);
  // "Places to visit" pages show each place as on the old site: name, photos, then the text (18 Dec 2026).
  const stacked = page.category === "places_to_visit";
  const taxi = page.layout === "taxi";
  const box = taxi ? (page.bookingBox ?? taxiPageBox(page.path)) : undefined;
  // Taxi pages: the cab cards for what the Cabs search form opens on, unless switched off in Admin → Pages.
  const found = box && page.cabCards?.show !== false ? (await getCabFares()).taxiPageCards(box) : null;
  // Taxi pages: their labels (saved, or the first short lines of a page saved before they had a box).
  const split = taxi && !page.badges ? splitBadges(page.blocks) : null;
  const badges = taxi ? (page.badges ?? split!.badges) : [];
  // An hourly (25 Dec 2026) or airport (26 Dec 2026) taxi page shows only its own fares: with none in
  // Cab fares, or the cards switched off, the old site's vehicle cards and old prices don't come back.
  const noOldCards = (box?.tab === "hourly" || box?.tab === "airport") && !found;
  const shown = shownBlocks(split ? split.blocks : page.blocks, live, hidden).filter((b) => !(noOldCards && b.type === "vehicles"));
  const tidied = taxi ? taxiBlocks(shown, found ? { title: page.cabCards?.title || null, cards: found.cards } : null, found?.title ?? null) : shown;
  // Photos the reworked look leaves on their own are stray on a taxi page (client, 20 Dec 2026).
  const blocks = reworked ? reworkBlocks(tidied, stacked).filter((b) => !(taxi && b.type === "image")) : tidied;
  // Company and legal pages belong to no part of the menu, so nothing is highlighted.
  // No old-site page underlines anything in the header: only /tours/, /destinations/ and /cars/
  // themselves do (client request, 21 Dec 2026).
  const section = "";
  // The ones in the gaps round the content; company and legal pages have none.
  const gaps = placeAdded(page.body ? [] : (page.added ?? []), pageSlots(taxi));
  const added = (after: string, className: string) => <AddedSections narrow placed={gaps.get(after) ?? []} className={className} />;
  const cardsAt = blocks.findIndex((b) => b.type === "cabOptions");
  const faqs = page.blocks.flatMap((b) => (b.type === "faq" ? b.items : []));

  return (
    <PhotoTextScope data={[page, live]}>
    <SiteShell section={section} dockAction={taxi ? null : undefined} taxiLinks={page.taxiLinks ?? true}>
      <PageHero
        title={page.title}
        crumb={page.title}
        heroImage={page.hero?.src ?? null}
        bookingBox={taxi}
        bookingInitial={box}
        note={page.lastUpdated && `Last updated ${longDate(page.lastUpdated)}`}
      />

      {added("hero", "pt-12 md:pt-14")}
      <article className="wrap flex flex-col gap-6 py-10 md:py-12">
        {/* Company and legal pages are written in the Word-style editor; the others in blocks. */}
        <PageBadges badges={badges} />
        {page.body ? <PostBody doc={page.body} tableWidth={PROSE} /> : null}
        {taxi ? (
          // Taxi pages: one spacing rhythm, as on the cab pages (client request, 20 Dec 2026).
          <div className="flex flex-col">
            {/* Without cab cards their gap is the top of the content. */}
            {cardsAt < 0 ? added("cards", `${BLEED} mb-12`) : null}
            {blocks.map((block, i) => (
              <Fragment key={i}>
                <div className={`${i ? taxiSpaceBefore(blocks[i - 1]!, block) : ""} [&>*]:mt-0!`}>
                  <Block block={block} index={i} reworked={reworked} stacked={stacked} drawn={drawn} />
                </div>
                {i === cardsAt ? added("cards", `${BLEED} mt-12 md:mt-14`) : null}
              </Fragment>
            ))}
          </div>
        ) : (
          <PageBlocks
            blocks={blocks}
            render={(slice, offset) => slice.map((block, i) => <Block key={offset + i} block={block} index={offset + i} reworked={reworked} stacked={stacked} drawn={drawn} />)}
          />
        )}
        {added("content", `${BLEED} mt-6`)}
        <LinkSections sections={page.linkSections} className="mt-6" />
        {page.path === "/contact-us/" ? <ContactDetails /> : null}
      </article>
      {added("links", "pb-10 md:pb-14")}

      <JsonLd data={await pageStructuredData({ path: page.path, title: page.title, fallbackTitle: page.seo.title, faqs })} />
    </SiteShell>
    </PhotoTextScope>
  );
}

/** Blocks that stand apart from the text on a taxi page: tables, photos, cards, FAQs, reviews. */
const isTaxiBox = (b: ShownBlock) => !["heading", "p", "list", "chips", "place"].includes(b.type);

/**
 * The space above a block on a taxi page, by what comes before it: the cab pages' rhythm
 * (cab-blocks.tsx). 48px above a main heading; 32px above a sub-heading or a place row (16px
 * right under a heading, 24px between place rows); a heading's text 12px under it; 16px between
 * paragraphs and lists; 24px around tables, cards and reviews.
 */
function taxiSpaceBefore(prev: ShownBlock, block: ShownBlock): string {
  if (block.type === "added" || prev.type === "added") return "mt-12 md:mt-14";
  if (block.type === "heading" || block.type === "place") {
    if (prev.type === "heading") return "mt-4";
    if (block.type === "place") return prev.type === "place" ? "mt-6" : "mt-8";
    return block.level <= 2 ? "mt-12" : block.level === 3 ? "mt-8" : "mt-6";
  }
  if (prev.type === "heading") return isTaxiBox(block) ? "mt-4" : "mt-3";
  if (prev.type === "intro") return "mt-10";
  if (isTaxiBox(block) || isTaxiBox(prev)) return "mt-6";
  return "mt-4";
}

/** "2025-03-20" → "March 20, 2025", as the old legal pages wrote it. */
const longDate = (iso: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));

/**
 * Contact Us: the business's name, phone, email and address, from the site settings
 * (they must match the Google listing) and not typed into the page.
 */
async function ContactDetails() {
  const { call, email, details: business } = await getContact();
  const rows = [
    { label: "Name", value: business.name },
    { label: "Sales/Support", value: call.value, href: call.href },
    { label: "Email", value: email.value, href: email.href },
    { label: "Address", value: `${business.street}, ${business.city}, ${business.region} ${business.postalCode}` },
  ];
  return (
    <dl className={`${PROSE} flex flex-col gap-3 text-[1.0625rem] leading-relaxed text-moss`}>
      {rows.map((row) => (
        <div key={row.label} className="flex flex-wrap gap-x-2">
          <dt className="font-semibold text-ink">{row.label}:</dt>
          <dd>
            {row.href ? (
              <a href={row.href} className="text-river underline decoration-mandarin underline-offset-4">
                {row.value}
              </a>
            ) : (
              row.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function shownBlocks(blocks: PageBlock[], live: Map<string, TourListCard>, hidden: ReadonlySet<string>): ShownBlock[] {
  return joinLinkParagraphs(blocks).flatMap<ShownBlock>((block) => {
    switch (block.type) {
      case "tours": {
        const cards = block.slugs.flatMap((slug) => live.get(slug) ?? []);
        if (!cards.length) return [];
        return [{ type: "tourCards", ...(block.title && { title: block.title }), layout: block.layout, ...(block.place && { place: block.place }), cards }];
      }
      case "cards": {
        const items = block.items.filter((item) => !hidden.has(item.href));
        return items.length ? [{ ...block, items }] : [];
      }
      case "list": {
        const items = block.items.filter((item) => !isHiddenLinkItem(item, hidden));
        return items.length ? [{ ...block, items }] : [];
      }
      default:
        return [block];
    }
  });
}

/** Point headings are numbered ("1. …") or sub-headings (H3+); keeps image-less points uniform with photo rows. */
const isPointHeading = (h: Extract<PageBlock, { type: "heading" }>) => h.level >= 3 || /^\d+[.)]\s/.test(h.text);

/**
 * The reworked look's groups: a heading with its paragraphs and photos (the photos before or
 * after the text) becomes one place row; a point heading without a photo also becomes a
 * place row so all pointers share the same style; a paragraph that is only links becomes tags.
 * With `manyPhotos`, photos that follow one another all join the place, to be swiped through.
 */
function reworkBlocks(blocks: ShownBlock[], manyPhotos: boolean): ShownBlock[] {
  type Paragraph = Extract<PageBlock, { type: "p" }>;
  type Photo = Extract<PageBlock, { type: "image" }>;
  const textEnd = (from: number) => {
    let j = from;
    while (blocks[j]?.type === "p" && !linkOnly(blocks[j] as Paragraph)) j++;
    return j;
  };
  const photosEnd = (from: number) => {
    let j = from;
    while (blocks[j]?.type === "image" && (manyPhotos || j === from)) j++;
    return j;
  };
  const out: ShownBlock[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    if (b.type === "heading") {
      // Heading, photos, then the text (most guide pages).
      const firstText = photosEnd(i + 1);
      if (firstText > i + 1) {
        const end = textEnd(firstText);
        if (end > firstText) {
          out.push({ type: "place", heading: b, paragraphs: blocks.slice(firstText, end) as Paragraph[], images: blocks.slice(i + 1, firstText) as Photo[] });
          i = end - 1;
          continue;
        }
      }
      // Heading, text, then the photos (if any).
      const end = textEnd(i + 1);
      if (end > i + 1) {
        const last = photosEnd(end);
        if (last > end || isPointHeading(b)) {
          out.push({ type: "place", heading: b, paragraphs: blocks.slice(i + 1, end) as Paragraph[], images: blocks.slice(end, last) as Photo[] });
          i = last - 1;
          continue;
        }
      }
    }
    if (b.type === "p") {
      const links = linkOnly(b);
      if (links) {
        out.push({ type: "chips", links });
        continue;
      }
    }
    out.push(b);
  }
  return out;
}

/** The links of a paragraph made only of links (2 or more, nothing but spaces between), else null. */
function linkOnly(p: Extract<PageBlock, { type: "p" }>): { text: string; href: string }[] | null {
  const links = p.content.filter((r): r is typeof r & { href: string } => Boolean(r.href)).map((r) => ({ text: r.text.trim(), href: r.href }));
  const onlyLinks = p.content.every((r) => r.href || !r.text.trim());
  return onlyLinks && links.length >= 2 ? links : null;
}

function Block({ block, index, reworked = false, stacked = false, drawn }: { block: ShownBlock; index: number; reworked?: boolean; stacked?: boolean; /** The added sections, ready to show. */ drawn: ReadonlyMap<ShownBlock, React.ReactNode> }) {
  switch (block.type) {
    case "added":
      return <div className={`${BLEED} mt-6 first:mt-0`}>{drawn.get(block)}</div>;
    case "place":
      return stacked ? <PlaceCard place={block} /> : <PlaceRow place={block} />;
    case "chips":
      return <LinkChips links={block.links} className={PROSE} />;
    case "image":
      if (reworked) {
        return (
          <figure className="mx-auto flex w-full max-w-[34rem] flex-col gap-2">
            <div className="relative aspect-[3/2] overflow-clip rounded-xl bg-river">
              <Image src={block.src} alt={block.alt} fill sizes="(min-width: 560px) 544px, 100vw" className="object-cover" />
            </div>
            <PhotoCaption src={block.src} caption={block.caption} className="text-[0.85rem] text-moss" />
          </figure>
        );
      }
      return <BlockView block={block} index={index} />;
    case "tourCards":
      return block.layout === "package" ? (
        <>
          {block.title ? <Heading level={2} text={block.title} /> : null}
          <PackageCards cards={block.cards} place={block.place} />
        </>
      ) : (
        <TourRail cards={block.cards} title={block.title} id={`cards-${index}`} />
      );
    case "cards":
      // The same small cards the old pages show for links to other pages.
      return (
        <CardRail
          id={`cards-${index}`}
          title={block.title}
          items={block.items.map((item) => ({ title: item.title, href: item.href, images: item.image ? [item.image] : [], duration: "", price: "", lines: [] }))}
        />
      );
    case "intro":
      return (
        <PageIntro>
          {block.paragraphs.map((p, i) => (
            <p key={i}>
              <Inline runs={p.content} />
            </p>
          ))}
        </PageIntro>
      );
    case "cabOptions":
      return (
        <section className="flex flex-col gap-4">
          {block.title ? <Heading level={2} text={block.title} /> : null}
          <div className={`${PROSE} mt-2`}>
            <CabOptionRows options={block.cards} />
          </div>
        </section>
      );
    case "reviews": {
      const rating = Math.round((block.reviews.reduce((n, r) => n + r.rating, 0) / block.reviews.length) * 10) / 10;
      return (
        <div className="overflow-clip rounded-2xl">
          <HubReviews name="Kajaawa" rating={rating} reviewCount={block.reviews.length} reviews={block.reviews} title={block.title} />
        </div>
      );
    }
    case "vehicles":
      return (
        <>
          {block.title ? <Heading level={2} text={block.title} /> : null}
          <CarCards
            items={block.items.map((v) => ({ title: v.name, href: null, images: v.image ? [v.image] : [], duration: "", price: v.price, lines: v.lines, cta: v.cta }))}
          />
        </>
      );
    default:
      return <BlockView block={block} index={index} />;
  }
}

/** A row of small tour cards, with its title above. */
function TourRail({ cards, title, id }: { cards: TourListCard[]; title?: string; id: string }) {
  return (
    <div className="-mx-(--gutter-x) py-4">
      <Rail label={title ?? "Tours"} heading={title ? { id, title } : undefined}>
        {cards.map((card) => (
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
              ...(card.price && { price: card.price.amount, priceLabel: card.price.label, priceUnit: card.price.unit }),
              priceOnRequest: !card.price,
            }}
          />
        ))}
      </Rail>
    </div>
  );
}

/** Compact cards of a package list: photo, title, duration, place, route, clamped description, includes, price. */
function PackageCards({ cards, place }: { cards: TourListCard[]; place?: string }) {
  return (
    <ul className={`${PACKAGE_LIST} grid gap-4 py-2`}>
      {cards.map((card) => (
        <PackageCardItem
          key={card.slug}
          title={card.title}
          href={resolveSitePath(card.href)}
          images={card.images}
          duration={card.duration ? shortDuration(card.duration) : null}
          place={place}
          route={card.route}
          summary={card.summary}
          tags={card.includes}
          price={card.price ?? null}
          priceFallback="Price on request"
          cta="View Details"
        />
      ))}
    </ul>
  );
}

/**
 * A place to visit (reworked pages, 17 Dec 2026), like the old site: its name and text on the
 * left, folded after a few lines, and a small photo on the right; on phones the photo is on top.
 */
function PlaceRow({ place }: { place: Extract<ShownBlock, { type: "place" }> }) {
  const H = place.heading.level <= 2 ? "h2" : place.heading.level === 3 ? "h3" : "h4";
  const image = place.images[0];
  return (
    <section className={`${PROSE} mt-4 flex flex-col-reverse gap-4 border-t border-ink/10 pt-6 sm:flex-row sm:items-start sm:gap-6`}>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <H className="font-display text-[1.35rem] leading-tight font-semibold tracking-[-0.01em] text-river">{place.heading.text}</H>
        <ReadMore lines={5} className="flex flex-col gap-3">
          {place.paragraphs.map((p, i) => (
            <p key={i} className="text-[1.0625rem] leading-relaxed text-moss">
              <Inline runs={p.content} />
            </p>
          ))}
        </ReadMore>
      </div>
      {image && (
        <figure className="w-full shrink-0 sm:w-56">
          <div className="relative aspect-[29/19] overflow-clip rounded-xl bg-river">
            <Image src={image.src} alt={image.alt} fill sizes="(min-width: 640px) 224px, 100vw" className="object-cover" />
          </div>
          <PhotoCaption src={image.src} caption={image.caption} className="mt-1.5 text-[0.82rem] text-moss" />
        </figure>
      )}
    </section>
  );
}

/** A place on a "places to visit" page: its name, its photos, then its text, folded after a few lines. */
function PlaceCard({ place }: { place: Extract<ShownBlock, { type: "place" }> }) {
  const H = place.heading.level <= 2 ? "h2" : place.heading.level === 3 ? "h3" : "h4";
  return (
    <section className={`${PROSE} mt-6 flex flex-col gap-3`}>
      <H className="font-display text-[1.35rem] leading-tight font-semibold tracking-[-0.01em] text-river">{place.heading.text}</H>
      {place.images.length ? <PlacePhotos photos={place.images.map((p) => ({ src: p.src, alt: p.alt, caption: p.caption }))} /> : null}
      <ReadMore lines={5} className="flex flex-col gap-3">
        {place.paragraphs.map((p, i) => (
          <p key={i} className="text-[1.0625rem] leading-relaxed text-moss">
            <Inline runs={p.content} />
          </p>
        ))}
      </ReadMore>
    </section>
  );
}
