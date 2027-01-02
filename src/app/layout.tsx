import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Martian_Mono, Schibsted_Grotesk } from "next/font/google";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { SiteTracking } from "@/features/analytics/components/site-tracking";
import { sharePhoto } from "@/features/media/server/photo-text";
import { getHomeSettings, getShareImage } from "@/features/settings/server/settings.service";
import { reloadPlaceScript } from "@/features/site-chrome/reload-place";
import "./globals.css";
import "./rupee.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  variable: "--font-bricolage",
  display: "swap",
});

const body = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-schibsted",
  display: "swap",
});

const mono = Martian_Mono({
  subsets: ["latin"],
  variable: "--font-martian",
  display: "swap",
  preload: false, // labels only; never on the critical path
});

// Title and description are the home page's (edited in the admin; the live page's own to begin with).
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getHomeSettings();
  const share = seo.image ? await sharePhoto(seo.image.src, seo.image.alt) : await getShareImage();
  return {
    metadataBase: new URL(siteConfig.url),
    title: seo.title,
    description: seo.description,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      url: "/",
      siteName: siteConfig.name,
      title: seo.title,
      description: seo.description,
      images: [share],
      locale: "en_US",
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#e2e8e4",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        {/* Before everything else: a reload keeps the visitor's place on the page. */}
        <script dangerouslySetInnerHTML={{ __html: reloadPlaceScript }} />
        {children}
        {/* Reads the address, which is only known per request on some pages: hence Suspense. */}
        <Suspense fallback={null}>
          <SiteTracking />
        </Suspense>
      </body>
    </html>
  );
}
