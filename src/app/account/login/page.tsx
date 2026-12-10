import type { Metadata } from "next";
import { LoginView } from "@/features/account/components/login-view";
import { SiteShell } from "@/features/site-chrome/components/site-shell";

export const metadata: Metadata = {
  title: "Log in",
  robots: { index: false, follow: false },
};

/**
 * Customer login by email code (CUSTOMER_ACCOUNTS.md, Phase 3). Static: `?next=` and the
 * login state are read in the browser.
 */
export default function AccountLoginPage() {
  return (
    <SiteShell section="/account/" dockAction={null}>
      <div className="wrap max-w-md pt-[calc(var(--header-h)+1.5rem)] pb-24 md:pt-[calc(var(--header-h)+3rem)] md:pb-32">
        <LoginView />
      </div>
    </SiteShell>
  );
}
