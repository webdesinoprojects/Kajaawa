import Link from "next/link";
import { home } from "@/content/home";
import { HomeCountdown } from "@/features/site-chrome/components/home-countdown";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { ArrowRightIcon } from "@/ui/icons";

/**
 * Any address that doesn't exist (status 404): a short note, a button to the home page, and a
 * countdown that takes the visitor there by itself after 5 seconds (client request, 21 Dec 2026).
 */
export default function NotFound() {
  const [homeLink] = home.nav;
  return (
    <SiteShell section="">
      <section className="wrap flex min-h-[70svh] flex-col justify-center gap-8 pt-[calc(var(--header-h)+3rem)] pb-14">
        <p className="label text-mandarin">404</p>
        <div className="flex flex-col gap-4">
          <h1 className="font-display text-display font-bold tracking-[-0.04em] uppercase">Page not found</h1>
          <p className="max-w-xl text-[1.05rem] text-moss">This page has moved or no longer exists. The home page has all our tours, destinations and cabs.</p>
        </div>
        <Link href="/" className="group inline-flex w-fit items-center gap-3 rounded-full bg-ink py-3 pr-3 pl-6 font-display font-semibold text-fog">
          Go to the {(homeLink?.label ?? "Home").toLowerCase()} page
          <span className="grid size-9 place-items-center rounded-full bg-mandarin text-ink transition-transform group-hover:translate-x-0.5">
            <ArrowRightIcon />
          </span>
        </Link>
        <HomeCountdown />
      </section>
    </SiteShell>
  );
}
