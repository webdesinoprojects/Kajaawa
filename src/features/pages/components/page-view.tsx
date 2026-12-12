import { taxiPageBox } from "@/content/cab-booking/taxi-pages";
import { BlurImage as Image } from "@/ui/blur-image";
import { EnquireLink } from "@/features/tours/components/enquire-link";
import { FIXED_PAGE_CATEGORIES } from "@/content/pages/categories";
import type { Page, PageBlock } from "@/content/pages/schema";
import { resolveSitePath } from "@/content/routes";
import { shortDuration } from "@/content/tours/slugs";
import { PostBody } from "@/features/blog/components/post-body";
import { getContact } from "@/features/settings/server/settings.service";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { RippleTile, TourCard } from "@/features/tours/components/tour-card";
import { liveTourCardsBySlug, type TourListCard } from "@/features/tours/server/tours.service";
import { ArrowRightIcon, CheckIcon, ClockIcon } from "@/ui/icons";
import { JsonLd } from "@/ui/json-ld";
import { Rail } from "@/ui/rail";
import { BlockView, CardRail, CarCards, Heading, hiddenPagePaths, isHiddenLinkItem, PageHero, pageStructuredData, PROSE, WIDE } from "./legacy-page-view";

/** A block as shown: a tour block carries its published tours' cards. */
type ShownBlock =
  | Exclude<PageBlock, { type: "tours" }>
  | { type: "tourCards"; title?: string; layout: "rail" | "package"; place?: string; cards: TourListCard[] };

/**
 * An old-site page that lives in the database (MOVE_PLAN.md): the same look as the
 * pages still in JSON (legacy-page-view.tsx), whose hero and blocks it shares.
 *
 * Tour cards are built from the tours themselves, read when the page renders, so a
 * tour's new price or photo shows here at once. Unpublished tours are left out, and so
 * are cards and link-list items that point to an unpublished page (decision 10.3); a
 * group with nothing left is hidden.
 */
export async function PageView({ page }: { page: Page }) {
  const [live, hidden] = await Promise.all([liveTourCardsBySlug(), hiddenPagePaths()]);
  const blocks = shownBlocks(page.blocks, live, hidden);
  const taxi = page.layout === "taxi";
  // Company and legal pages belong to no part of the menu, so nothing is highlighted.
  const section = taxi ? "/cars/" : FIXED_PAGE_CATEGORIES.includes(page.category) ? "" : "/tours/";
  const faqs = page.blocks.flatMap((b) => (b.type === "faq" ? b.items : []));

  return (
    <SiteShell section={section} dockAction={taxi ? null : undefined} taxiLinks>
      <PageHero
        title={page.title}
        crumb={page.title}
        heroImage={page.hero?.src ?? null}
        bookingBox={taxi}
        bookingInitial={taxi ? (page.bookingBox ?? taxiPageBox(page.path)) : undefined}
        note={page.lastUpdated && `Last updated ${longDate(page.lastUpdated)}`}
      />

      <article className="wrap flex flex-col gap-6 py-10 md:py-12">
        {/* Company and legal pages are written in the Word-style editor; the others in blocks. */}
        {page.body ? <PostBody doc={page.body} /> : null}
        {blocks.map((block, i) => (
          <Block key={i} block={block} index={i} />
        ))}
        {page.path === "/contact-us/" ? <ContactDetails /> : null}
      </article>

      <JsonLd data={await pageStructuredData({ path: page.path, title: page.title, fallbackTitle: page.seo.title, faqs })} />
    </SiteShell>
  );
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
  return blocks.flatMap<ShownBlock>((block) => {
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

function Block({ block, index }: { block: ShownBlock; index: number }) {
  switch (block.type) {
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
            sizes="(min-width: 640px) 272px, 62vw"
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

/** The big cards of a package list: photo, title, duration, place, route, short description, includes, price. */
function PackageCards({ cards, place }: { cards: TourListCard[]; place?: string }) {
  return (
    <ul className={`${WIDE} grid gap-5 py-2`}>
      {cards.map((card) => (
        <li key={card.slug} className="group relative grid overflow-clip rounded-xl border border-ink/10 bg-cloud sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="relative aspect-[4/3] bg-river sm:aspect-auto sm:min-h-full">
            {card.image ? (
              <Image src={card.image} alt="" fill sizes="(min-width: 640px) 420px, 100vw" className="object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.02]" />
            ) : (
              <RippleTile />
            )}
          </div>
          <div className="flex flex-col gap-3 p-5 md:p-6">
            <h3 className="font-display text-[1.3rem] leading-snug font-semibold tracking-[-0.01em]">
              <a href={resolveSitePath(card.href)} className="after:absolute after:inset-0">
                {card.title}
              </a>
            </h3>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.9rem] text-moss">
              {card.duration ? (
                <span className="inline-flex items-center gap-1.5">
                  <ClockIcon />
                  {shortDuration(card.duration)}
                </span>
              ) : null}
              {place ? <span>{place}</span> : null}
            </p>
            {card.route ? <p className="text-[0.92rem] font-medium">{card.route}</p> : null}
            {card.summary ? <p className="line-clamp-4 text-[0.95rem] leading-relaxed text-moss">{card.summary}</p> : null}
            {card.includes.length ? (
              <ul className="flex flex-wrap gap-2">
                {card.includes.map((word) => (
                  <li key={word} className="inline-flex items-center gap-1.5 rounded-full bg-fog px-3 py-1 text-[0.82rem]">
                    <CheckIcon className="text-mandarin" />
                    {word}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-auto flex items-end justify-between gap-4 pt-2">
              {card.price ? (
                <p className="flex flex-col">
                  <span className="text-[0.78rem] text-moss">{card.price.label}</span>
                  <span className="font-mono text-[1.25rem] font-semibold tabular-nums">₹{card.price.amount}</span>
                  {card.price.unit ? <span className="text-[0.75rem] text-moss">{card.price.unit}</span> : null}
                </p>
              ) : (
                <p className="font-display text-[1.15rem] font-semibold">Price on request</p>
              )}
              {card.price ? (
                <span className="relative z-10 inline-flex shrink-0 items-center gap-2 rounded-xl bg-ink px-4 py-2.5 font-display text-[0.92rem] font-semibold text-fog">
                  View Details
                  <ArrowRightIcon />
                </span>
              ) : (
                <EnquireLink title={card.title} className="relative z-10 shrink-0 inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-mandarin px-4 py-2 font-display text-[0.9rem] font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px">
                  Send query
                  <ArrowRightIcon />
                </EnquireLink>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
