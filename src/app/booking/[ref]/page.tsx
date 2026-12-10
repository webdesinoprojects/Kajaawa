import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingStatusView } from "@/features/bookings/components/booking-status-view";
import { getContact } from "@/features/settings/server/settings.service";
import { SiteShell } from "@/features/site-chrome/components/site-shell";

export const metadata: Metadata = {
  title: "Your booking",
  // A customer's own booking: never indexed.
  robots: { index: false, follow: false },
};

/**
 * Where Cashfree sends the customer after paying (BOOKING_AND_PAYMENT.md 7d, phase 5).
 * The reference is only known when someone visits, and the site header reads the address,
 * so the whole page renders at visit time (inside Suspense); the status itself is read in
 * the browser from our server.
 */
export default function BookingPage() {
  return (
    <Suspense fallback={<div className="wrap max-w-3xl pt-32"><div className="h-64 animate-pulse rounded-2xl bg-cloud" /></div>}>
      <Page />
    </Suspense>
  );
}

async function Page() {
  const { call } = await getContact();
  return (
    <SiteShell section="/cars/" dockAction={null}>
      <div className="wrap max-w-3xl pt-[calc(var(--header-h)+1.5rem)] pb-14 md:pt-[calc(var(--header-h)+3rem)] md:pb-18">
        <BookingStatusView phone={call.value} />
      </div>
    </SiteShell>
  );
}
