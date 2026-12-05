import Image from "next/image";
import Link from "next/link";
import { resolveSitePath } from "@/content/routes";
import { home } from "@/content/home";
import { SiteSearch } from "@/features/search/components/site-search";
import { HeaderShell } from "./header-shell";

const DESTINATIONS_HOME = "/destinations/";

export function SiteHeader({ section }: { section: string }) {
  const { nav, brand } = home;
  // The old site's menu (Home, Tours, Cabs) plus Destinations after Home, which opens
  // the list of destinations (app/destinations/page.tsx).
  //
  // The link is a fixed address. The header must not read the database: it is in
  // every page's shared shell, so cached data here would make every page with an address
  // parameter (/tours/<slug>/, /cars/<slug>/…) rebuild that shell when destinations change,
  // which fails (500).
  const [first, ...rest] = nav;
  const destinations = { label: "Destinations", href: DESTINATIONS_HOME };
  const items = [first, destinations, ...rest];

  return (
    <HeaderShell>
      <div className="wrap flex h-(--header-h) items-center justify-between gap-3 sm:gap-6">
        <Link href="/" aria-label={`${brand.name} home`} className="shrink-0">
          <Image src={brand.logo} alt={brand.name} width={300} height={59} preload className="h-auto w-24 max-[359px]:w-20 sm:w-32" />
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-0.5 sm:gap-6">
          <ul className="flex items-center sm:gap-6">
            {items.map((item) => (
              // Phones: the logo is the way home, so "Home" is left out to fit the row.
              <li key={item.href} className={item === first ? "max-sm:hidden" : undefined}>
                <a
                  href={resolveSitePath(item.href)}
                  aria-current={item.href === section || (item === destinations && section.startsWith("/destinations/")) ? (section === "/" ? "page" : "true") : undefined}
                  className="relative block px-1.5 py-2 font-display text-[0.875rem] leading-5 font-medium after:absolute after:inset-x-1.5 max-[359px]:px-1 max-[359px]:text-[0.8rem] max-[359px]:after:inset-x-1 sm:px-2 sm:text-[0.95rem] sm:after:inset-x-2 after:bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-500 after:ease-out-expo hover:after:scale-x-100 aria-[current]:after:scale-x-100"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          <SiteSearch />
        </nav>
      </div>
    </HeaderShell>
  );
}
