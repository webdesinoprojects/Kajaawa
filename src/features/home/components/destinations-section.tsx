import Image from "next/image";
import { resolveSitePath } from "@/content/routes";
import { home } from "@/content/home";
import { ArrowUpRightIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { RippleTile } from "@/features/tours/components/tour-card";

/**
 * The homepage's link lists (tourism guides, packages, camping, honeymoon,
 * Arunachal, things to do), each as a row of photo cards. Titles and links are
 * the live site's, word for word.
 */
export function DestinationsSection() {
  const groups = home.destinationGroups;

  return (
    <section aria-label="Destinations" className="flex flex-col gap-20 py-24 md:gap-28 md:py-32">
      {groups.map((group, g) => (
        <Rail key={group.title} label={group.title} heading={{ id: `dest-group-${g}`, title: group.title }}>
          {group.items.map((item) => (
            <a
              key={item.href}
              href={resolveSitePath(item.href)}
              draggable={false}
              className="group relative block aspect-square w-[56vw] max-w-[15rem] shrink-0 snap-start overflow-clip rounded-xl bg-river sm:w-[15rem]"
            >
              {item.image ? (
                <Image src={item.image} alt="" fill sizes="(min-width: 640px) 240px, 56vw" draggable={false} className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.02]" />
              ) : (
                <RippleTile />
              )}
              <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/85 via-river-deep/15 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-fog">
                <span className="font-display text-[1.05rem] leading-snug font-semibold tracking-[-0.01em]">{item.title}</span>
                <ArrowUpRightIcon className="shrink-0 transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px" />
              </span>
            </a>
          ))}
        </Rail>
      ))}
    </section>
  );
}
