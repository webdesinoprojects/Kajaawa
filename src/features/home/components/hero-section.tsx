import {
  getContact,
  getHomeSettings,
} from "@/features/settings/server/settings.service";
import { SiteSearch } from "@/features/search/components/site-search";
import { ArrowRightIcon, WhatsAppIcon } from "@/ui/icons";
import { HeroGallery } from "./hero-gallery";
import { HeroVideo } from "./hero-video";
import { BlurImage as Image } from "@/ui/blur-image";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/**
 * The headline is the page's own title, set as four masked lines, each with its own look
 * (the lines are edited in the admin, MOVE_PLAN.md 10.40). The intro sequence is pure
 * CSS (see `.hero-line` / `.hero-slit` in globals.css) so it plays on first paint.
 */
const LINE_STYLES = [
  "",
  "pl-[8vw]",
  "[font-stretch:78%]",
  "text-river",
] as const;

export async function HeroSection() {
  const [{ headline, intro, heroPhotos, heroTexts, showHeroFilm, heroMedia }, contact] = await Promise.all([
    getHomeSettings(),
    getContact(),
  ]);
  const [lead] = intro;

  return (
    <PhotoTextScope data={{ heroPhotos, heroMedia }}>
    <section
      id="top"
      aria-labelledby="hero-title"
      className="relative pt-[calc(var(--header-h)+1.5rem)] md:pt-[calc(var(--header-h)+2.5rem)]"
    >
      <div className="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="flex flex-col gap-6 lg:col-span-7 md:gap-7">
          <h1
            id="hero-title"
            // Full width on phones/tablets; shares the row with the gallery from lg up.
            className="font-display text-hero font-bold tracking-[-0.045em] uppercase [font-variation-settings:'opsz'_96] lg:text-[clamp(2.25rem,3.6vw,4rem)]"
          >
            {headline.map((text, i) => (
              <span
                key={i}
                className={`hero-line ${LINE_STYLES[i]}`}
                style={{ "--i": i } as React.CSSProperties}
              >
                <span>{text}</span>
              </span>
            ))}
          </h1>

          <p
            className="hero-fade max-w-[34rem] text-[1.0625rem] leading-relaxed text-moss md:text-lg"
            style={{ "--delay": "650ms" } as React.CSSProperties}
          >
            {lead}
          </p>

          {/* Home's search lives here; the header shows one on every other page (client request, 26 Dec 2026). On tablet up the
              column is only as wide as the buttons row, so the bar lines up with it. */}
          <div className="flex w-full flex-col gap-3 md:w-fit">
            <div
              className="hero-fade"
              style={{ "--delay": "720ms" } as React.CSSProperties}
            >
              <SiteSearch variant="bar" hints={heroTexts.searchHints} button={heroTexts.searchButton} />
            </div>

            <div
              className="hero-fade hidden flex-wrap items-center gap-3 md:flex"
              style={{ "--delay": "780ms" } as React.CSSProperties}
            >
              <a
                href="#enquiry"
                className="group inline-flex items-center gap-3 rounded-full bg-ink py-3 pr-3 pl-6 font-display text-base font-semibold text-fog transition-colors hover:bg-river"
              >
                {heroTexts.enquiryButton}
                <span className="grid size-9 place-items-center rounded-full bg-mandarin text-lg text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
                  <ArrowRightIcon />
                </span>
              </a>
              <a
                href={contact.whatsappQueryHref}
                data-wa-page=""
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2.5 rounded-full border border-ink/20 px-5 py-3.5 text-[0.95rem] transition-colors hover:border-ink"
              >
                <WhatsAppIcon className="text-lg" />
                <span className="text-moss">{heroTexts.whatsappLabel}</span>
                <span className="font-mono text-[0.8rem] tabular-nums">
                  {contact.whatsapp.value}
                </span>
              </a>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <HeroGallery photos={heroPhotos} />
        </div>
      </div>

      {/* Panorama video (tablet up): opens from a slit on load (CSS), then widens to full bleed on scroll (GSAP).
          Admin → Home page can switch it off, or put another film or one photo there (19 Dec 2026). */}
      {showHeroFilm ? (
      <div className="relative mt-10 hidden md:mt-12 md:block">
        <div
          data-motion="panorama"
          className="relative overflow-clip [clip-path:inset(0_var(--gutter-x)_0_var(--gutter-x)_round_28px)]"
        >
          <div className="hero-slit relative aspect-[4/3] w-full sm:aspect-[16/7] lg:aspect-[16/5.5]">
            {heroMedia.kind === "photo" && heroMedia.photo ? (
              <Image src={heroMedia.photo.src} alt={heroMedia.photo.alt} altFallback={heroTexts.filmDescription} fill sizes="100vw" className="object-cover" />
            ) : (
              <HeroVideo label={heroTexts.filmDescription} src={heroMedia.film} poster={heroMedia.poster} />
            )}
            {/* Bottom edge: a soft blur that fades into the page, no hard line. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 backdrop-blur-md [mask-image:linear-gradient(to_bottom,transparent,black_75%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-b from-transparent to-fog/70"
            />
          </div>
        </div>
        <div
          aria-hidden="true"
          className="wrap mt-4 flex justify-end label text-moss"
        >
          ↓
        </div>
      </div>
      ) : null}
    </section>
    </PhotoTextScope>
  );
}
