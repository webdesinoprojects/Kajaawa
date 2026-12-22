import type { Metadata } from "next";
import { hasAddressCode } from "@/content/address-codes";
import { listLivePackageSlugs } from "@/features/cab-booking/server/cab-fares.service";
import { TaxiPackagePage, packageMetadata } from "@/features/cab-booking/package-page";

/**
 * An earlier taxi package's page: /taxi-packages/<slug>/. Packages added since 21 Dec 2026
 * (address with its code) live at /cars/<slug>/ (app/cars/[slug]/page.tsx); src/proxy.ts 301s
 * them there from this folder.
 */

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

export async function generateStaticParams() {
  const slugs = (await listLivePackageSlugs()).filter((slug) => !hasAddressCode(slug, "taxiPackage"));
  // Next needs at least one address to build the route; with none, one that is "not found"
  // (the page answers 404 for it, as the blog routes do; 22 Dec 2026).
  return (slugs.length ? slugs : ["none-yet"]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/taxi-packages/[slug]">): Promise<Metadata> {
  return packageMetadata((await params).slug);
}

export default async function TaxiPackageRoute({ params }: PageProps<"/taxi-packages/[slug]">) {
  return <TaxiPackagePage slug={(await params).slug} />;
}
