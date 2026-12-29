import { resolveSitePath } from "@/content/routes";
import { RippleTile } from "@/features/tours/components/tour-card";
import { BlurImage as Image } from "@/ui/blur-image";
import { ArrowUpRightIcon } from "@/ui/icons";

/** A square photo with a title, opening a page: the home page's rows of cards. */
export function PhotoCard({ title, href, image }: { title: string; href: string; image: string | null }) {
  return (
    <a
      href={resolveSitePath(href)}
      draggable={false}
      className="group relative block aspect-square w-[56vw] max-w-[15rem] shrink-0 snap-start overflow-clip rounded-xl bg-river sm:w-[15rem]"
    >
      {image ? (
        <Image src={image} alt="" fill sizes="(min-width: 640px) 240px, 56vw" draggable={false} className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.02]" />
      ) : (
        <RippleTile />
      )}
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/85 via-river-deep/15 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-fog">
        <span className="font-display text-[1.05rem] leading-snug font-semibold tracking-[-0.01em]">{title}</span>
        <ArrowUpRightIcon className="shrink-0 transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px" />
      </span>
    </a>
  );
}
