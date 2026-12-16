import { getHomeSettings } from "@/features/settings/server/settings.service";
import { ArrowRightIcon } from "@/ui/icons";

/** "Couldn't find what you're looking for?" banner that opens the enquiry popup. Shown on every screen size. Its two lines are edited on Admin → Home page. */
export async function FindBanner() {
  const { findBanner } = await getHomeSettings();
  return (
    <div id="find" className="wrap scroll-mt-24 pt-10 md:pt-14">
      <a href="#enquiry" className="group mx-auto flex w-full max-w-3xl items-center justify-between gap-4 rounded-xl bg-river p-5 text-fog transition-colors hover:bg-river-deep md:px-8 md:py-6">
        <span className="flex flex-col gap-1">
          <span className="font-display text-[1.2rem] leading-tight font-bold tracking-[-0.02em]">{findBanner.title}</span>
          <span className="text-[0.88rem] text-fog/75">{findBanner.text}</span>
        </span>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mandarin text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
          <ArrowRightIcon />
        </span>
      </a>
    </div>
  );
}
