import type { Metadata } from "next";
import { AccountDetails } from "@/features/account/components/account-details";
import { SiteShell } from "@/features/site-chrome/components/site-shell";

export const metadata: Metadata = {
  title: "My details",
  robots: { index: false, follow: false },
};

/** The customer's own name and phone (CUSTOMER_ACCOUNTS.md, Phase 6). Static; read in the browser. */
export default function AccountDetailsPage() {
  return (
    <SiteShell section="/account/" dockAction={null}>
      <div className="wrap max-w-xl pt-[calc(var(--header-h)+1.5rem)] pb-24 md:pt-[calc(var(--header-h)+3rem)] md:pb-32">
        <AccountDetails />
      </div>
    </SiteShell>
  );
}
