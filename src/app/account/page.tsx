import type { Metadata } from "next";
import { AccountHome } from "@/features/account/components/account-home";
import { SiteShell } from "@/features/site-chrome/components/site-shell";

export const metadata: Metadata = {
  title: "My bookings",
  // A customer's own page: never indexed.
  robots: { index: false, follow: false },
};

/**
 * The customer's account (CUSTOMER_ACCOUNTS.md). Static: who is logged in is read in the
 * browser, so this page needs no request-time rendering.
 */
export default function AccountPage() {
  return (
    <SiteShell section="/account/" dockAction={null}>
      <div className="wrap max-w-3xl pt-[calc(var(--header-h)+1.5rem)] pb-24 md:pt-[calc(var(--header-h)+3rem)] md:pb-32">
        <AccountHome />
      </div>
    </SiteShell>
  );
}
