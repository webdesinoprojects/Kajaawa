import { BlurImage as Image } from "@/ui/blur-image";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { businessLd } from "@/content/business";

import { home } from "@/content/home";
import { getContact } from "@/features/settings/server/settings.service";
import type { LegacyPage, PageBlock, PageCard, PageTableCell } from "@/content/pages";
import { resolveSitePath } from "@/content/routes";
import { tourSlugFromHref } from "@/content/tours/slugs";
import { taxiPageBox } from "@/content/cab-booking/taxi-pages";
import type { Badge, BadgeIcon } from "@/content/pages/taxi-badges";
import type { BoxInitial } from "@/features/cab-booking/components/booking-box";
import { SiteBookingBox } from "@/features/cab-booking/components/site-booking-box";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { Inline } from "@/features/tours/components/content-blocks";
import { ReadMore } from "@/features/experiences/components/read-more";
import { listHiddenPagePaths } from "@/features/pages/server/pages.service";
import { liveTourCardsBySlug } from "@/features/tours/server/tours.service";
import { RippleTile, TourCard } from "@/features/tours/components/tour-card";
import { CardPhotos } from "./card-photos";
import { joinLinkParagraphs, linksOfList } from "@/content/links/link-blocks";
import { LinkChips, splitHead, TABLE_HEAD, TABLE_HEAD_CELL } from "./page-look";
import { IconStrip } from "@/ui/icon-strip";
import { ArrowRightIcon, CarIcon, CheckIcon, ChevronDownIcon, ClockIcon, HeadsetIcon, RupeeCheckIcon, ShieldCheckIcon, SteeringIcon } from "@/ui/icons";
import { JsonLd } from "@/ui/json-ld";
import { Breadcrumbs, type TrailStep } from "@/ui/breadcrumbs";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { PhotoCaption } from "@/ui/photo-text";

const HOME_STEP: TrailStep = { label: "Home", href: "/" };

/**
 * A page copied from the old site (location guides, tour-package lists, taxi pages,
 * about/contact/legal, /places/): its own wording, in its own order, in the new design.
 * The first H1 (or, where the old page had none, its first heading) opens the hero.
 */
export async function LegacyPageView({ page: original }: { page: LegacyPage }) {
  const page = await withoutUnpublishedLinks(original);
  const titleIndex = page.blocks.findIndex((b) => b.type === "heading" && b.level === 1);
  const firstHeading = titleIndex >= 0 ? titleIndex : page.blocks.findIndex((b) => b.type === "heading");
  const titleBlock = firstHeading >= 0 ? (page.blocks[firstHeading] as Extract<PageBlock, { type: "heading" }>) : null;
  // Blocks before the title (e.g. the taxi pages' badges) follow right after the hero.
  const body = page.blocks.filter((_, i) => i !== firstHeading);
  const isCab = page.template === "cab-template";
  const faqs = page.blocks.flatMap((b) => (b.type === "faq" ? b.items : []));

  return (
    <PhotoTextScope data={page}>
    <SiteShell section="" dockAction={isCab ? null : undefined} taxiLinks>
      <PageHero
        title={titleBlock?.text ?? null}
        titleTag={titleBlock && titleBlock.level === 1 ? "h1" : "h2"}
        crumb={titleBlock?.text ?? page.seo.title}
        heroImage={page.hero?.src ?? null}
        bookingBox={isCab}
        bookingInitial={isCab ? taxiPageBox(page.url) : undefined}
      />

      <article className="wrap flex flex-col gap-6 py-10 md:py-12">
        <PageBlocks blocks={body} render={(b, i) => <LegacyBlocks blocks={b} offset={i} />} />
      </article>

      <JsonLd data={await pageStructuredData({ path: page.url, title: titleBlock?.text ?? null, fallbackTitle: page.seo.title, faqs })} />
    </SiteShell>
    </PhotoTextScope>
  );
}

/**
 * The top of every old-site page: photo, breadcrumb (Home / title), the title, and on the
 * taxi pages the cab booking box. Shared by the pages still in JSON and the ones in the
 * database (page-view.tsx), so both look the same.
 */
export function PageHero({
  title,
  titleTag = "h1",
  crumb,
  trail = [HOME_STEP],
  heroImage,
  bookingBox,
  bookingInitial,
  note,
}: {
  title: string | null;
  titleTag?: "h1" | "h2";
  /** The page itself, last in the breadcrumb. */
  crumb: string;
  /** The breadcrumb's steps above the page; Home by default. */
  trail?: readonly TrailStep[];
  heroImage: string | null;
  bookingBox: boolean;
  /** Where the booking box opens (a taxi page's place), if the page names one. */
  bookingInitial?: BoxInitial;
  /** A short line under the title ("Last updated …" on the legal pages). */
  note?: string;
}) {
  const TitleTag = titleTag;
  return (
    <section className="wrap pt-[calc(var(--header-h)+1.25rem)] md:pt-[calc(var(--header-h)+2rem)]">
      <div className={`relative isolate overflow-clip rounded-2xl bg-river-deep text-cloud sm:px-8 md:px-12 md:py-10 ${bookingBox ? "px-4 py-6 sm:py-10" : "px-5 py-10"}`}>
        {heroImage ? (
          <div aria-hidden="true" className="absolute inset-0 -z-10">
            <Image src={heroImage} alt="" fill preload sizes="100vw" className="object-cover" />
            <div className="absolute inset-0 bg-[linear-gradient(100deg,rgb(8_44_41/0.9)_0%,rgb(8_44_41/0.7)_50%,rgb(8_44_41/0.35)_100%)]" />
          </div>
        ) : null}
        <Breadcrumbs
          trail={trail}
          current={crumb}
          className="mb-3"
          stepsClassName="text-cloud/70"
          linkClassName="hover:text-cloud"
          currentClassName="text-cloud"
        />
        {title ? (
          <TitleTag className="max-w-[22ch] font-display text-[clamp(1.9rem,3.8vw,3.5rem)] leading-[0.98] font-bold tracking-[-0.04em]">{title}</TitleTag>
        ) : null}
        {note ? <p className="mt-4 label text-cloud/70">{note}</p> : null}
        {bookingBox ? (
          <div id="book" className="mt-5 scroll-mt-28 text-ink sm:mt-8">
            <Suspense fallback={<div className="h-48 rounded-2xl bg-fog/90" />}>
              {/* No sticky tabs bar on these pages (client request, 20 Dec 2026). */}
              <SiteBookingBox initial={bookingInitial} />
            </Suspense>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * A taxi page's short selling points ("No Hidden Charges"), with icons, on the page above its
 * first heading: a strip like the destination pages' facts under their top photo (client
 * request, 20 Dec 2026).
 */
export function PageBadges({ badges }: { badges: readonly Badge[] }) {
  return (
    <IconStrip
      label="Why book with us"
      items={badges.map((b) => {
        const Icon = BADGE_ICON[b.icon] ?? CheckIcon;
        return { icon: <Icon />, text: b.text };
      })}
    />
  );
}

/** The icon of each label icon choice (Admin → Pages → Labels). */
const BADGE_ICON: Record<BadgeIcon, typeof CheckIcon> = {
  car: CarIcon,
  rupee: RupeeCheckIcon,
  steering: SteeringIcon,
  headset: HeadsetIcon,
  shield: ShieldCheckIcon,
  check: CheckIcon,
};

/**
 * These pages keep their own card text until they move into the database. Cards for
 * tours that aren't published are left out (so no card leads to a 404), and so are
 * cards and link-list items that point to a moved page that isn't published
 * (decision 10.3); a card group with none left is hidden.
 */
async function withoutUnpublishedLinks(original: LegacyPage): Promise<LegacyPage> {
  const page = { ...original, blocks: joinLinkParagraphs(original.blocks) };
  if (!page.blocks.some((b) => b.type === "cards" || b.type === "list")) return page;
  const [live, hidden] = await Promise.all([liveTourCardsBySlug(), hiddenPagePaths()]);
  const blocks = page.blocks.flatMap<PageBlock>((block) => {
    if (block.type === "list") {
      const items = block.items.filter((item) => !isHiddenLinkItem(item, hidden));
      return items.length ? [{ ...block, items }] : [];
    }
    if (block.type !== "cards") return [block];
    const items = block.items.filter((item) => {
      const slug = tourSlugFromHref(item.href);
      return slug ? live.has(slug) : !(item.href && hidden.has(item.href));
    });
    return items.length ? [{ ...block, items }] : [];
  });
  return { ...page, blocks };
}

/** Addresses of moved pages that aren't published; empty (logged) if the database can't be read. */
export async function hiddenPagePaths(): Promise<ReadonlySet<string>> {
  try {
    return new Set(await listHiddenPagePaths());
  } catch (error) {
    console.error("[pages] Could not read unpublished pages; their links stay:", error);
    return new Set();
  }
}

/** A link-list item that is only a link to an unpublished page ("Shillong Tour Packages"). */
export function isHiddenLinkItem(item: { href?: string; text: string }[], hidden: ReadonlySet<string>): boolean {
  const links = item.filter((run) => run.text.trim() !== "");
  return links.length > 0 && links.every((run) => run.href !== undefined && hidden.has(run.href));
}

export const PROSE = "mx-auto w-full max-w-[46rem]";
export const WIDE = "mx-auto w-full max-w-[72rem]";
/** The package list cards: wider than the text so their photos keep a landscape shape (18 Dec 2026). */
export const PACKAGE_LIST = "mx-auto w-full max-w-[60rem]";

/**
 * Splits off leading intro blocks (headings, paragraphs, lists) before the first card
 * section so long SEO intros collapse behind "Show more" / "Show less" above the cards. A section
 * added inside that intro ends it there, so it is never folded away itself.
 */
export function PageBlocks<T extends { type: string }>({
  blocks,
  render,
}: {
  blocks: T[];
  render: (slice: T[], indexOffset: number) => React.ReactNode;
}) {
  const cards = blocks.findIndex((b) => b.type === "cards" || b.type === "tourCards");
  const added = blocks.findIndex((b) => b.type === "added");
  const firstCards = added >= 0 && added < cards ? added : cards;
  const isIntroBlock = (b: T) => b.type === "heading" || b.type === "p" || b.type === "list";
  const hasIntroBody = firstCards > 0 && blocks.slice(0, firstCards).every(isIntroBlock) && blocks.slice(0, firstCards).some((b) => b.type === "p" || b.type === "list");

  if (!hasIntroBody) return <>{render(blocks, 0)}</>;

  const intro = blocks.slice(0, firstCards);
  const rest = blocks.slice(firstCards);

  return (
    <>
      <div className={PROSE}>
        <ReadMore lines={6} moreLabel="Show more" lessLabel="Show less" className="flex flex-col gap-4">
          {render(intro, 0)}
        </ReadMore>
      </div>
      {render(rest, firstCards)}
    </>
  );
}

/** Renders blocks in order; a heading right before a card group becomes that group's title row. */
function LegacyBlocks({ blocks, offset = 0 }: { blocks: PageBlock[]; offset?: number }) {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    const next = blocks[i + 1];
    if (b.type === "heading" && next?.type === "cards" && cardKind(next.items) === "rail") {
      out.push(<CardRail key={offset + i} items={next.items} title={b.text} level={b.level} id={`cards-${offset + i}`} />);
      i++;
      continue;
    }
    out.push(<BlockView key={offset + i} block={b} index={offset + i} />);
  }
  return <>{out}</>;
}

function cardKind(items: PageCard[]): "package" | "car" | "rail" {
  if (items.every((c) => !c.href)) return "car";
  if (items.some((c) => c.lines.join(" ").length > 220)) return "package";
  return "rail";
}

export function Heading({ level, text, id }: { level: number; text: string; id?: string }) {
  if (level <= 2)
    return (
      <h2 id={id} className={`${PROSE} mt-10 font-display text-title font-semibold tracking-[-0.02em] first:mt-0`}>
        {text}
      </h2>
    );
  if (level === 3) return <h3 className={`${PROSE} mt-4 font-display text-[1.4rem] leading-tight font-semibold tracking-[-0.01em]`}>{text}</h3>;
  if (level === 4) return <h4 className={`${PROSE} mt-2 font-display text-[1.2rem] font-semibold`}>{text}</h4>;
  return <h5 className={`${PROSE} mt-2 font-display text-[1.1rem] font-semibold`}>{text}</h5>;
}

/** One block of an old-site page. Text, lists, tables, photos, FAQs and buttons look the same on the database pages (page-view.tsx). */
export function BlockView({ block, index }: { block: PageBlock; index: number }) {
  switch (block.type) {
    case "heading":
      return <Heading level={block.level} text={block.text} />;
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
        <List className={`${PROSE} flex flex-col gap-2.5`}>
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3 text-[1.0625rem] leading-relaxed text-moss">
              {block.ordered ? (
                <span className="mt-0.5 font-mono text-[0.85rem] text-mandarin tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              ) : (
                <span aria-hidden="true" className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-mandarin" />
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
      return <Table caption={block.caption} head={block.head} rows={block.rows} />;
    case "image":
      return (
        <figure className={`${PROSE} flex flex-col gap-3`}>
          <div className="relative aspect-[16/10] overflow-clip rounded-xl bg-river">
            <Image src={block.src} alt={block.alt} fill sizes="(min-width: 760px) 736px, 100vw" className="object-cover" />
          </div>
          <PhotoCaption src={block.src} caption={block.caption} className="text-[0.88rem] text-moss" />
        </figure>
      );
    case "faq":
      return (
        <div className={`${PROSE} flex flex-col`}>
          {block.items.map((item, i) => (
            <details key={i} name={`faq-${index}`} className="group border-b border-ink/10 first:border-t">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-4 font-display text-[1.08rem] font-semibold [&::-webkit-details-marker]:hidden">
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
    case "button":
      return (
        <p className={PROSE}>
          <a
            href={/^(tel:|mailto:|https?:)/.test(block.href) ? block.href : resolveSitePath(block.href)}
            className="inline-flex items-center gap-2 rounded-xl bg-mandarin px-5 py-3 font-display font-semibold text-ink transition-transform hover:-translate-y-px"
          >
            {block.label}
          </a>
        </p>
      );
    case "cards": {
      const kind = cardKind(block.items);
      if (kind === "package") return <PackageList items={block.items} />;
      if (kind === "car") return <CarCards items={block.items} />;
      return <CardRail items={block.items} id={`cards-${index}`} />;
    }
  }
}

/* ----------------------------------------------------------------- Cards */

const href = (h: string | null) => (h ? resolveSitePath(h) : "#enquiry");

/** "₹13,450" / "33,000" / "Starting From 25,700per person on twin sharing basis" → parts for the card. */
function priceParts(price: string) {
  const m = price.match(/^(.*?)(₹?\s*[\d,]+(?:\/-)?)(.*)$/);
  if (!m) return null;
  return { label: m[1]!.trim(), amount: m[2]!.replace(/^₹\s*/, "").trim(), unit: m[3]!.trim() };
}

export function CardRail({ items, title, level = 2, id }: { items: PageCard[]; title?: string; level?: number; id: string }) {
  const rail = (
    <Rail label={title ?? "Tours"} heading={title ? { id, title } : undefined}>
      {items.map((item, i) => {
        const p = item.price ? priceParts(item.price) : null;
        return (
          <TourCard
            key={`${item.href}-${i}`}
            layout="rail"
            compact
            sizes="(min-width: 640px) 208px, 46vw"
            tour={{
              title: item.title,
              href: href(item.href),
              image: item.images[0] ?? null,
              ...(item.duration && { duration: item.duration }),
              ...(p && { price: p.amount, ...(p.label && { priceLabel: p.label }), ...(p.unit && { priceUnit: p.unit }) }),
            }}
          />
        );
      })}
    </Rail>
  );
  // Level-3 group titles keep their level for the page outline; Rail draws an h2.
  return <div className={`-mx-(--gutter-x) py-4 ${level > 2 ? "[&_h2]:text-[1.4rem]" : ""}`}>{rail}</div>;
}

/** Compact horizontal card for tour-package list pages (shared by DB and legacy JSON pages). */
export function PackageCardItem({
  title,
  href: link,
  images,
  duration,
  place,
  route,
  summary,
  tags,
  price,
  priceFallback,
  cta,
}: {
  title: string;
  href: string;
  images: string[];
  duration?: string | null;
  place?: string | null;
  route?: string | null;
  summary?: string | null;
  tags: string[];
  price: { label?: string; amount: string; unit?: string } | null;
  priceFallback?: string;
  cta?: string | null;
}) {
  return (
    <li className="group relative grid overflow-clip rounded-xl border border-ink/10 bg-cloud sm:grid-cols-[18rem_minmax(0,1fr)] md:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="relative aspect-[16/10] overflow-clip bg-river sm:aspect-auto sm:h-full sm:min-h-[15rem]">
        {images.length ? (
          <CardPhotos photos={images.map((src) => ({ src }))} href={link} sizes="(min-width: 768px) 352px, (min-width: 640px) 288px, 100vw" />
        ) : (
          <RippleTile />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2 p-4 md:p-5">
        <h3 className="font-display text-[1.12rem] leading-snug font-semibold tracking-[-0.01em] md:text-[1.18rem]">
          <a href={link} className="after:absolute after:inset-0 after:z-[5]">
            {title}
          </a>
        </h3>
        {duration || place ? (
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.84rem] text-moss">
            {duration ? (
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon />
                {duration}
              </span>
            ) : null}
            {place ? <span>{place}</span> : null}
          </p>
        ) : null}
        {route ? <p className="truncate text-[0.86rem] font-medium text-ink/90">{route}</p> : null}
        {summary ? <p className="line-clamp-2 text-[0.88rem] leading-relaxed text-moss">{summary}</p> : null}
        {tags.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <li key={t} className="inline-flex items-center gap-1 rounded-full bg-fog px-2.5 py-0.5 text-[0.76rem]">
                <CheckIcon className="text-mandarin" />
                {t}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-4 pt-1.5">
          {price ? (
            <p className="flex flex-wrap items-baseline gap-x-1.5">
              {price.label ? <span className="text-[0.74rem] text-moss">{price.label}</span> : null}
              <span className="font-mono text-[1.15rem] font-semibold tabular-nums">₹{price.amount}</span>
              {price.unit ? <span className="text-[0.72rem] text-moss">{price.unit}</span> : null}
            </p>
          ) : priceFallback ? (
            <p className="font-display text-[1.05rem] font-semibold">{priceFallback}</p>
          ) : (
            <span />
          )}
          {cta ? (
            <span className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-ink px-3.5 py-2 font-display text-[0.86rem] font-semibold text-fog">
              {cta}
              <ArrowRightIcon />
            </span>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** Tour-package list (the old "package-card"): photo, title, duration, place, route, write-up, inclusions, price. */
function PackageList({ items }: { items: PageCard[] }) {
  return (
    <ul className={`${PACKAGE_LIST} grid gap-4 py-2`}>
      {items.map((item, i) => {
        const p = item.price ? priceParts(item.price) : null;
        const [place, route, text, ...tags] = item.lines;
        return (
          <PackageCardItem
            key={`${item.href}-${i}`}
            title={item.title}
            href={href(item.href)}
            images={item.images}
            duration={item.duration}
            place={place}
            route={route}
            summary={text}
            tags={tags}
            price={p}
            cta={item.cta}
          />
        );
      })}
    </ul>
  );
}

/** Cab cards on the taxi pages ("Hatchback", price, extras, "Book Now" → enquiry). */
export function CarCards({ items }: { items: PageCard[] }) {
  return (
    <ul className={`${PACKAGE_LIST} grid gap-3 sm:grid-cols-2 lg:grid-cols-4`}>
      {items.map((item, i) => (
        <li key={`${item.title}-${i}`} className="flex flex-col gap-2 rounded-xl border border-ink/10 bg-cloud p-3">
          <div className="relative aspect-[16/9] overflow-clip rounded-lg bg-fog">
            {item.images[0] ? <Image src={item.images[0]} alt="" fill sizes="(min-width: 1024px) 260px, (min-width: 640px) 45vw, 90vw" className="object-contain" /> : null}
          </div>
          <h3 className="font-display text-[1.2rem] font-semibold">{item.title}</h3>
          {item.price ? <p className="font-mono text-[1.2rem] font-semibold tabular-nums">{item.price}</p> : null}
          <ul className="flex flex-col gap-1 text-[0.9rem] text-moss">
            {item.lines.map((l, j) => (
              <li key={j}>{l}</li>
            ))}
          </ul>
          {item.cta ? (
            <a href="#enquiry" className="mt-auto inline-flex items-center justify-center rounded-xl bg-mandarin px-4 py-2.5 font-display font-semibold text-ink">
              {item.cta}
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/* ----------------------------------------------------------------- Table */

/** Every content and cab page's table: the text's width (18 Dec 2026). */
export function Table({
  caption,
  head: givenHead,
  rows: givenRows,
}: {
  caption?: string;
  head: PageTableCell[][];
  rows: PageTableCell[][];
}) {
  const { head, rows } = splitHead(givenHead, givenRows);
  const content = (c: PageTableCell) => (c.href ? <a href={resolveSitePath(c.href)} className="text-river underline decoration-mandarin underline-offset-4">{c.text}</a> : c.text);
  return (
    <div className={`${PROSE} scrollbar-none overflow-x-auto rounded-xl border border-ink/10`}>
      <table className={`w-full border-collapse ${Math.max(...[...head, ...rows].map((r) => r.length)) > 2 ? "min-w-[30rem]" : ""}`}>
        {caption ? <caption className="bg-ink px-4 py-3 text-left font-display font-semibold text-fog">{caption}</caption> : null}
        {head.length ? (
          <thead className={TABLE_HEAD}>
            {head.map((row, r) => (
              <tr key={r}>
                {row.map((c, i) => (
                  <th key={i} scope="col" colSpan={c.colSpan} rowSpan={c.rowSpan} className={`px-4 py-3 text-left align-bottom text-[0.85rem] font-semibold ${TABLE_HEAD_CELL}`}>
                    {content(c)}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
        ) : null}
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-t border-ink/10">
              {row.map((c, i) => (
                <td key={i} colSpan={c.colSpan} rowSpan={c.rowSpan} className="px-4 py-3 align-top text-[0.95rem]">
                  {c.image ? (
                    <span className="flex items-center gap-3">
                      <span className="relative size-12 shrink-0 overflow-clip rounded-lg bg-cloud">
                        <Image src={c.image.src} alt={c.image.alt} fill sizes="48px" className="object-cover" />
                      </span>
                      {content(c)}
                    </span>
                  ) : (
                    content(c)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ----------------------------------------------------------------- SEO */

const shillongTaxiPages = new Set(["/shillong-taxi/", "/shillong-airport-taxi/", "/shillong-sightseeing-taxi/"]);

/** Breadcrumb, FAQ and (Shillong taxi pages) business details for Google. Shared with the database pages. */
export async function pageStructuredData({
  path,
  title,
  fallbackTitle,
  faqs,
}: {
  path: string;
  title: string | null;
  fallbackTitle: string;
  faqs: { question: string; answer: { text: string }[] }[];
}) {
  const url = `${siteConfig.url}${path}`;
  const graph: object[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: "Home", item: `${siteConfig.url}/` },
        ...(title ? [{ name: title, item: url }] : []),
      ].map((entry, i) => ({ "@type": "ListItem", position: i + 1, ...entry })),
    },
  ];
  // The Shillong taxi pages carry the Google Business Profile details (local SEO).
  if (shillongTaxiPages.has(path)) {
    const business = businessLd(`${siteConfig.url}${home.brand.logo}`, (await getContact()).details);
    graph.push(business, {
      "@type": "TaxiService",
      name: title ?? fallbackTitle,
      url,
      areaServed: "Shillong",
      provider: { "@id": business["@id"] },
    });
  }
  if (faqs.length) {
    graph.push({
      "@type": "FAQPage",
      url,
      mainEntity: faqs.map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: q.answer.map((r) => r.text).join("") },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}
