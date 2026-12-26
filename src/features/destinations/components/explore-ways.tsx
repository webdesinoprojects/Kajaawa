/**
 * The destination page's four ways in: tours (its own page), things to do,
 * attractions and cabs (sections further down). One big tile and three smaller
 * ones, each a photo with its count set large.
 */
import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import { SmoothAnchor } from "@/features/experiences/components/smooth-anchor";
import { ArrowUpRightIcon } from "@/ui/icons";

export type Way = { label: string; count: number; unit: string; href: string; image: { src: string; alt: string } };

export function ExploreWays({ name, ways, title }: { name: string; ways: Way[]; title?: string }) {
  if (!ways.length) return null;
  return (
    <section aria-labelledby="ways-title" className="wrap flex flex-col gap-8 pt-12 md:gap-10 md:pt-16">
      <h2 id="ways-title" className="font-display text-title font-bold tracking-[-0.03em]">
        {title ?? `Explore ${name} your way`}
      </h2>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-12 md:grid-rows-2 md:gap-4">
        {ways.map((w, i) => (
          <li
            key={w.label}
            className={
              // Fewer than four (an empty page has no tile, 26 Dec 2026): they widen to fill the block.
              i === 0
                ? `col-span-2 md:row-span-2 ${ways.length === 1 ? "md:col-span-12" : "md:col-span-6"}`
                : i === 1
                  ? `col-span-2 md:col-span-6 ${ways.length === 2 ? "md:row-span-2" : ""}`
                  : ways.length === 3
                    ? "col-span-2 md:col-span-6"
                    : "md:col-span-3"
            }
          >
            <Tile way={w} big={i === 0} wide={i === 1 || (i === 2 && ways.length === 3)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tile({ way, big, wide }: { way: Way; big: boolean; wide: boolean }) {
  const inner = (
    <>
      <Image
        src={way.image.src}
        alt={way.image.alt}
        fill
        sizes={big || wide ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"}
        className="object-cover transition-[scale] duration-[1.2s] ease-out-expo group-hover:scale-[1.02]"
      />
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/90 via-river-deep/25 to-transparent" />
      <span className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-fog/90 text-ink backdrop-blur transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px md:top-5 md:right-5">
        <ArrowUpRightIcon />
      </span>
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-5 text-fog md:p-6">
        <span className={`font-display leading-[0.9] font-bold tracking-[-0.04em] tabular-nums ${big ? "text-[clamp(3.5rem,8vw,7rem)]" : "text-[clamp(2.25rem,4vw,3.25rem)]"}`}>{way.count}</span>
        <span className={`font-display font-semibold tracking-[-0.01em] ${big ? "text-[clamp(1.25rem,2vw,1.6rem)]" : "text-[1.05rem]"}`}>{way.label}</span>
        <span className="text-[0.82rem] text-fog/70">{way.unit}</span>
      </span>
    </>
  );
  const shape = big
    ? "aspect-[4/3] md:aspect-auto md:h-full md:min-h-[30rem] rounded-xl"
    : wide
      ? "aspect-[16/9] md:aspect-auto md:h-full rounded-xl"
      : "aspect-[4/5] md:aspect-auto md:h-full rounded-xl";
  const className = `group relative block h-full overflow-hidden bg-cloud ${shape}`;
  // The tours tile opens its own page; the rest scroll to their section here.
  return way.href.startsWith("#") ? (
    <SmoothAnchor href={way.href as `#${string}`} className={className}>
      {inner}
    </SmoothAnchor>
  ) : (
    <Link href={way.href} className={className}>
      {inner}
    </Link>
  );
}
