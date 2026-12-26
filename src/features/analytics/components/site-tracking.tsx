"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { ADMIN_BASE } from "@/config/admin";

/** Google Tag Manager: holds the Google Ads tags (calls, WhatsApp, enquiries), managed at tagmanager.google.com. */
const GTM_ID = "GTM-W4F5TSGS";
/** Google Analytics 4: page visits. Not inside the Tag Manager container; adding it there too would count visits twice. */
const GA_ID = "G-N3QXPF35JM";

/**
 * Google's visitor tracking (client request, 26 Dec 2026), on every page except the admin's.
 * They wait until the page has fully loaded (lazyOnload), so their ~350 KB never slows it down.
 * Only on the built site: `npm run dev` must not add our own test visits to the client's numbers.
 */
export function SiteTracking() {
  const pathname = usePathname();
  if (process.env.NODE_ENV !== "production") return null;
  if (pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`)) return null;

  return (
    <>
      <Script id="gtm" strategy="lazyOnload">
        {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`}
      </Script>
      <noscript>
        <iframe
          src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
          title="Google Tag Manager"
          height="0"
          width="0"
          style={{ display: "none", visibility: "hidden" }}
        />
      </noscript>
      <Script id="ga4-src" src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="lazyOnload" />
      <Script id="ga4" strategy="lazyOnload">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA_ID}');`}
      </Script>
    </>
  );
}
