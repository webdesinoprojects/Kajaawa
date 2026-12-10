import Image from "next/image";
import Link from "next/link";
import { resolveSitePath } from "@/content/routes";
import { home } from "@/content/home";
import { AccountButton } from "@/features/account/components/account-button";
import { HeaderShell } from "./header-shell";

const DESTINATIONS_HOME = "/destinations/";

export function SiteHeader({ section }: { section: string }) {
  const { nav, brand } = home;
  // The old site's menu (Home, Tours, Cabs) plus Destinations after Home, which opens
  // the list of destinations (app/destinations/page.tsx), and Blog at the end (decision 10.12:
  // taken out again if the client disagrees).
  //
  // The link is a fixed address. The header must not read the database: it is in
  // every page's shared shell, so cached data here would make every page with an address
  // parameter (/tours/<slug>/, /cars/<slug>/…) rebuild that shell when destinations change,
  // which fails (500).
  const [first, ...rest] = nav;
  const destinations = { label: "Destinations", href: DESTINATIONS_HOME };
  const items = [first, destinations, ...rest, { label: "Blog", href: "/blog/" }];

  return (
    <HeaderShell>
      <div className="wrap flex h-(--header-h) items-center justify-between gap-2 max-[359px]:gap-1 sm:gap-6">
        <Link href="/" aria-label={`${brand.name} home`} className="shrink-0">
          <Image src={brand.logo} alt={brand.name} width={300} height={59} preload className="h-auto w-16 min-[360px]:w-20 min-[480px]:w-24 md:w-32" />
        </Link>

        <nav aria-label="Primary" className="flex items-center md:gap-6">
          <ul className="flex items-center md:gap-6">
            {items.map((item) => (
              // Phones and small tablets (under 768px): the logo is the way home, so "Home" is
              // left out to fit the row. Under 480px there is no room for "Blog" next to the
              // account button either (decided 10 Dec 2026); search and the footer still find it.
              // Widths measured with the account button: every step fits from 320px up.
              <li key={item.href} className={item === first ? "max-md:hidden" : item.href === "/blog/" ? "max-[479px]:hidden" : undefined}>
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
