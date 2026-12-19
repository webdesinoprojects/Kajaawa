import { getHomeSettings } from "@/features/settings/server/settings.service";
import { ArrowRightIcon, HeadsetIcon } from "@/ui/icons";

/**
 * "Couldn't find what you're looking for?" banner that opens the enquiry popup. Shown on every
 * screen size. Its two lines and its button text are edited on Admin → Home page. A little larger
 * than before, with a button like the one in a destination's "Couldn't find" box (19 Dec 2026).
 */
export async function FindBanner() {
  const { findBanner } = await getHomeSettings();
  return (
    <div id="find" className="wrap scroll-mt-24 pt-10 md:pt-14">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 rounded-2xl bg-river p-6 text-fog md:flex-row md:items-center md:justify-between md:gap-8 md:px-10 md:py-9">
        <div className="flex items-start gap-4 md:gap-5">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-jade text-xl text-river-deep md:size-14 md:text-2xl">
            <HeadsetIcon />
          </span>
          <div className="flex flex-col gap-1.5">
            <p className="font-display text-[1.45rem] leading-tight font-bold tracking-[-0.02em] md:text-[1.75rem]">{findBanner.title}</p>
            <p className="text-[0.98rem] leading-relaxed text-fog/80 md:text-[1.05rem]">{findBanner.text}</p>
          </div>
        </div>
        <a
          href="#enquiry"
          className="group inline-flex shrink-0 items-center justify-between gap-3 self-start rounded-full bg-mandarin py-2 pr-2 pl-6 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px md:self-center"
        >
          {findBanner.button}
          <span className="grid size-10 place-items-center rounded-full bg-fog text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
            <ArrowRightIcon />
          </span>
        </a>
      </div>
    </div>
  );
}
