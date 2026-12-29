import { resolveSitePath } from "@/content/routes";
import type { LinkIcon } from "@/content/settings/icon-links";
import { liveLinkTest } from "@/features/links/server/live-links";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { ArrowRightIcon, BedIcon, BinocularsIcon, CalendarCheckIcon, CarIcon, ClockIcon, CupIcon, DepartIcon, FlagIcon, GridIcon, PaddleIcon, PageIcon, PhotoIcon, PinIcon, StarIcon, SteeringIcon, TentIcon } from "@/ui/icons";
import { ScrollRow } from "@/ui/scroll-row";

const ICON: Record<LinkIcon, typeof CarIcon> = {
  destination: PinIcon,
  tours: BinocularsIcon,
  cabs: CarIcon,
  attractions: FlagIcon,
  experiences: PaddleIcon,
  hotels: BedIcon,
  camping: TentIcon,
  packages: SteeringIcon,
  airport: DepartIcon,
  hourly: ClockIcon,
  calendar: CalendarCheckIcon,
  food: CupIcon,
  photos: PhotoIcon,
  star: StarIcon,
  guide: PageIcon,
  all: GridIcon,
};

/**
 * The icon links under the home page's search bar (client request, 29 Dec 2026; the enquiry and
 * WhatsApp buttons were there), from Admin → Home page. No boxes round them (user, 29 Dec
 * 2026). Always one line, which scrolls sideways when there are too many. A link whose page isn't live is left out.
 */
export async function IconLinks() {
  const [{ iconLinks }, isLive] = await Promise.all([getHomeSettings(), liveLinkTest()]);
  const links = iconLinks.filter((l) => isLive(l.href));
  if (!links.length) return null;
  return (
    <nav id="icon-links" aria-label="Quick links">
      <ScrollRow label="Quick links" count={links.length} className="-mx-(--gutter-x) gap-1 px-(--gutter-x) pt-4 pb-1 md:mx-0 md:gap-5 md:px-0 md:pt-5">
        {links.map((l, i) => {
          const Icon = ICON[l.icon];
          return (
            <li key={`${l.href}-${i}`} className="max-md:grow">
              <a href={resolveSitePath(l.href)} className="group flex flex-col items-center gap-2 px-4 py-1 text-center transition-transform duration-200 active:scale-95">
                <Icon className="text-[1.6rem] text-mandarin transition-[translate,color] duration-500 ease-out-expo group-hover:-translate-y-1 group-hover:text-river md:text-[1.75rem]" />
                {/* The arrow says it opens something; no underline (user, 29 Dec 2026). It hangs beside the name, so the icon is centred over the name alone. */}
                <span className="relative font-display text-[0.85rem] leading-tight font-semibold transition-colors duration-300 group-hover:text-river md:text-[0.92rem]">
                  {l.label}
                  <ArrowRightIcon className="absolute top-[0.25em] left-full ml-1 text-[0.8em] text-mandarin transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5" />
                </span>
              </a>
            </li>
          );
        })}
      </ScrollRow>
    </nav>
  );
}
