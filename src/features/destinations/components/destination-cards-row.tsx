import Link from "next/link";
import { ArrowUpRightIcon } from "@/ui/icons";
import { BlurImage as Image } from "@/ui/blur-image";
import { Rail } from "@/ui/rail";

/** One big destination card: where it leads, how many things are there ("12 tours") and an optional line beside it. */
export type DestinationRowCard = { slug: string; name: string; image: { src: string }; href: string; count: string; note?: string };

/**
 * The row of big destination cards at the top of a list page (/tours/, /attractions/): a photo per
 * destination with its name and how much it has. Its title is the page's main heading. Swipes on
 * phones, arrows on computers (Rail). Hidden without cards.
 */
export function DestinationCardsRow({ id, cards, title, text }: { id: string; cards: readonly DestinationRowCard[]; title: string; text?: string }) {
  if (!cards.length) return null;
  return (
    <section aria-labelledby={id} className="mb-14 md:mb-18">
      <Rail
        label={title}
        heading={{
          id,
          title,
          main: true,
          // A little bigger than a section title.
          size: "text-[clamp(1.7rem,3vw,2.6rem)] leading-[1.05]",
          ...(text && { below: <div className="wrap"><p className="max-w-2xl text-[1.02rem] text-moss">{text}</p></div> }),
        }}
      >
        {cards.map((card) => (
          <div key={card.slug} className="w-[78vw] max-w-[22rem] shrink-0 snap-start sm:w-[21rem]">
            <DestinationCard card={card} />
          </div>
        ))}
      </Rail>
    </section>
  );
}

function DestinationCard({ card }: { card: DestinationRowCard }) {
  return (
    <Link
      href={card.href}
      aria-label={`${card.name}: ${card.count}`}
      className="group relative block aspect-[4/5] overflow-clip rounded-2xl bg-river text-fog focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mandarin"
    >
      <Image
        src={card.image.src}
        alt=""
        fill
        sizes="(min-width: 640px) 336px, 78vw"
        className="object-cover transition-transform duration-[1.4s] ease-out-expo group-hover:scale-[1.04]"
      />
      {/* Darker towards the bottom, so the name and numbers read on any photo. */}
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/25 to-transparent" />
      <span className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-fog/90 text-ink transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
        <ArrowUpRightIcon />
      </span>
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-5">
        <h3 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] leading-none font-bold tracking-[-0.03em]">{card.name}</h3>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.82rem] tracking-[0.06em] uppercase">
          <span className="rounded-full bg-fog/15 px-2.5 py-1 backdrop-blur-sm">{card.count}</span>
          {card.note ? <span>{card.note}</span> : null}
        </p>
      </div>
    </Link>
  );
}
