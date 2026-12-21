import Image from "next/image";
import { home } from "@/content/home";
import { isUploadPath } from "@/ui/upload-photos";

/**
 * What visitors see while a page is still on its way (client request, 21 Dec 2026), instead of
 * a blank screen or the previous page standing still: the logo, a small road with a cab driving
 * along it, and a line of text. It fades in only after a moment (.page-loader in globals.css), so
 * a quick page never flashes it. Plain markup and CSS, so it shows before any script runs.
 */
export default function Loading() {
  const { brand } = home;
  return (
    <div role="status" aria-live="polite" className="page-loader fixed inset-0 z-[100] grid place-items-center bg-fog px-6">
      <div className="flex w-full max-w-xs flex-col items-center gap-7 text-center">
        <Image src={brand.logo} alt={brand.name} width={300} height={59} preload unoptimized={isUploadPath(brand.logo)} className="h-auto w-36 sm:w-40" />

        {/* The road: a dashed line with hills behind and a cab driving across. */}
        <div aria-hidden="true" className="relative h-14 w-full overflow-hidden">
          <svg viewBox="0 0 240 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-3 h-9 w-full text-jade">
            <path d="M0 40 L0 26 Q30 6 60 22 T120 18 T180 12 T240 24 L240 40 Z" fill="currentColor" opacity="0.55" />
            <path d="M0 40 L0 32 Q40 18 90 30 T170 26 T240 30 L240 40 Z" fill="currentColor" />
          </svg>
          <div className="absolute inset-x-0 bottom-2 h-[3px] rounded-full bg-ink/80" />
          <div className="page-loader-dashes absolute inset-x-0 bottom-[3px] h-px" />
          <div className="page-loader-cab absolute bottom-[5px] left-0 text-mandarin">
            <svg viewBox="0 0 32 16" className="h-4 w-8">
              <path d="M3 11V8.5L6.5 4.5H19L24 8.5H29V11Z" fill="currentColor" />
              <path d="M8 5.6H12.5V8.2H6Z M14 5.6H18.4L21.6 8.2H14Z" fill="#e2e8e4" />
              <circle cx="9" cy="12.2" r="2.3" fill="#13201d" />
              <circle cx="23.5" cy="12.2" r="2.3" fill="#13201d" />
            </svg>
          </div>
        </div>

        <p className="font-display text-[1.05rem] font-semibold tracking-[-0.01em] text-ink">
          Getting your page ready<span className="page-loader-dots" aria-hidden="true" />
        </p>
        <span className="sr-only">Loading</span>
      </div>
    </div>
  );
}
