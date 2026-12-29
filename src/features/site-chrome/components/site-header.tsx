import { Suspense } from "react";
import Image from "next/image";
// The logo is at its old WordPress address: shown as the file itself, not through /_next/image (19 Dec 2026).
import { isUploadPath } from "@/ui/upload-photos";
import { resolveSitePath } from "@/content/routes";
import { home } from "@/content/home";
import { AccountButton } from "@/features/account/components/account-button";
import { HeaderSearchFallback, SiteSearch } from "@/features/search/components/site-search";
import { HeaderShell } from "./header-shell";

const DESTINATIONS_HOME = "/destinations/";

export function SiteHeader({ section, underNotice }: { section: string; underNotice?: boolean }) {
  const { nav, brand } = home;
  // The old site's menu (Home, Tours, Cabs) plus Destinations after Home, which opens
  // the list of destinations (app/destinations/page.tsx). Blog is in the footer, not here
  // (client decision, 14 Dec 2026).
  //
  // The link is a fixed address. The header must not read the database: it is in
  // every page's shared shell, so cached data here would make every page with an address
  // parameter (/tours/<slug>/, /cars/<slug>/…) rebuild that shell when destinations change,
  // which fails (500).
  const [first, ...rest] = nav;
  const destinations = { label: "Destinations", href: DESTINATIONS_HOME };
  const items = [first, destinations, ...rest];

  return (
    <HeaderShell underNotice={underNotice}>
      <div className="wrap flex h-(--header-h) items-center justify-between gap-2 max-[399px]:gap-1 sm:gap-6">
        <a href={resolveSitePath("/")} aria-label={`${brand.name} home`} className="shrink-0">
          <Image src={brand.logo} alt={brand.name} width={300} height={59} preload unoptimized={isUploadPath(brand.logo)} className="h-auto w-16 min-[360px]:w-20 min-[480px]:w-24 md:w-32" />
        </a>

        {/* Every page but home, which has its own search in the hero (client request, 26 Dec 2026).
            Suspense: the search reads the page address, unknown while a page with an address
            parameter is prerendered. */}
        {section === "/" ? null : (
          <Suspense fallback={<HeaderSearchFallback />}>
            <SiteSearch />
          </Suspense>
        )}

        <nav aria-label="Primary" className="flex items-center md:gap-6">
          <ul className="flex items-center md:gap-6">
            {items.map((item) => (
              // Phones and small tablets (under 768px): the logo is the way home, so "Home" is
              // left out to fit the row.
              <li key={item.href} className={item === first ? "max-md:hidden" : undefined}>
                <a
                  href={resolveSitePath(item.href)}
                  aria-current={item.href === section || (item === destinations && section.startsWith("/destinations/")) ? (section === "/" ? "page" : "true") : undefined}
                  className="relative block px-1 py-2 font-display text-[0.8rem] leading-5 font-medium after:absolute after:inset-x-1 max-[359px]:px-0.5 max-[359px]:after:inset-x-0.5 min-[480px]:px-1.5 min-[480px]:text-[0.875rem] min-[480px]:after:inset-x-1.5 md:px-2 md:text-[0.95rem] md:after:inset-x-2 after:bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-500 after:ease-out-expo hover:after:scale-x-100 aria-[current]:after:scale-x-100"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          {/* Who is logged in is read in the browser: the header stays static (see above). */}
          <AccountButton />
        </nav>
      </div>
    </HeaderShell>
  );
}
