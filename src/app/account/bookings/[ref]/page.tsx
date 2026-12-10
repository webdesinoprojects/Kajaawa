import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountBooking } from "@/features/account/components/account-booking";
import { SiteShell } from "@/features/site-chrome/components/site-shell";

export const metadata: Metadata = {
  title: "Your booking",
  // A customer's own booking: never indexed.
  robots: { index: false, follow: false },
};

/**
 * One booking in the customer's account (CUSTOMER_ACCOUNTS.md, Phase 6). The reference is
 * only known when someone visits, so the page renders at visit time inside Suspense (like
 * /booking/<ref>/); the booking itself is read in the browser.
 */
export default function AccountBookingPage() {
  return (
    <Suspense fallback={<div className="wrap max-w-3xl pt-32"><div className="h-64 animate-pulse rounded-2xl bg-cloud" /></div>}>
      <SiteShell section="/account/" dockAction={null}>
        <div className="wrap max-w-3xl pt-[calc(var(--header-h)+1.5rem)] pb-24 md:pt-[calc(var(--header-h)+3rem)] md:pb-32">
          <AccountBooking />
        </div>
      </SiteShell>
    </Suspense>
  );
}
