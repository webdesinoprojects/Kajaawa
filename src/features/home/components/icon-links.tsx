import { resolveSitePath } from "@/content/routes";
import type { LinkIcon } from "@/content/settings/icon-links";
import { liveLinkTest } from "@/features/links/server/live-links";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { BedIcon, BinocularsIcon, CalendarCheckIcon, CarIcon, ClockIcon, CupIcon, DepartIcon, FlagIcon, GridIcon, PaddleIcon, PageIcon, PhotoIcon, PinIcon, StarIcon, SteeringIcon, TentIcon } from "@/ui/icons";
import { BlurImage } from "@/ui/blur-image";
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
 * 2026). Always one line, which scrolls sideways when there are too many. A link whose page
 * isn't live is left out. No arrows. Each icon is centred over its name; on phones the first name
 * starts in line with the search icon in the bar: at the bar's own edge it looked too far left, as
 * that end is round (client request, 31 Dec 2026; user, 1 Jan 2027).
 * A link may have the staff's own uploaded icon instead (client request, 31 Dec 2026).
 */
export async function IconLinks() {
  const [{ iconLinks }, isLive] = await Promise.all([getHomeSettings(), liveLinkTest()]);
  const links = iconLinks.filter((l) => isLive(l.href));
  if (!links.length) return null;
  return (
    <PhotoTextScope data={links}>
      <nav id="icon-links" aria-label="Quick links">
        <ScrollRow label="Quick links" count={links.length} className="-mx-(--gutter-x) gap-4 pr-(--gutter-x) pl-[calc(var(--gutter-x)+0.65rem)] pt-4 pb-1 md:mx-0 md:gap-5 md:px-0 md:pt-5">
          {links.map((l, i) => {
            const Icon = ICON[l.icon];
            return (
              <li key={`${l.href}-${i}`}>
                <a href={resolveSitePath(l.href)} className="group flex flex-col items-center gap-2 px-4 py-1 text-center transition-transform duration-200 max-md:px-2 active:scale-95">
                  {l.image ? (
                    <BlurImage src={l.image} alt="" aria-hidden="true" width={56} height={56} placeholder="empty" className="size-[1.6rem] object-contain transition-[translate] duration-500 ease-out-expo group-hover:-translate-y-1 md:size-[1.75rem]" />
                  ) : (
                    <Icon className="text-[1.6rem] text-mandarin transition-[translate,color] duration-500 ease-out-expo group-hover:-translate-y-1 group-hover:text-river md:text-[1.75rem]" />
                  )}
                  <span className="font-display text-[0.85rem] leading-tight font-semibold transition-colors duration-300 group-hover:text-river md:text-[0.92rem]">
                    {l.label}
                  </span>
                </a>
              </li>
            );
          })}
        </ScrollRow>
      </nav>
    </PhotoTextScope>
  );
}
