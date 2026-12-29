import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { MotionDirector } from "@/motion/motion-director";
import { ContactDock } from "./contact-dock";
import { EditPageButton } from "./edit-page-button";
import { HashFreeLinks } from "./hash-free-links";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { TaxiLinks } from "./taxi-links";
import { WhatsAppPageMessage } from "./whatsapp-page-message";

/**
 * Shared page frame: skip link, header, main, footer, contact dock and the motion island.
 * `section` is the nav path this page belongs to ("/" for home, "/tours/" for tour pages); ""
 * underlines nothing (a destination's own pages: only the /destinations/ list underlines
 * Destinations, client request 21 Dec 2026).
 * `dockAction` replaces the phone dock's "Send Enquiry" button.
 */
export function SiteShell({
  children,
  section = "/",
  dockAction,
  enquiry = true,
  taxiLinks = false,
  notice,
}: {
  children: React.ReactNode;
  section?: string;
  /** Replaces the dock's "Send Enquiry" button; `null` removes it. */
  dockAction?: React.ReactNode | null;
  /**
   * Every `#enquiry` link opens the enquiry form as a popup (never scrolls to a form).
   * Pages with their own popup (prefilled from the page) pass false.
   */
  enquiry?: boolean;
  /** Pages carried over from the old site keep its "Our Taxi Service" links, just above the footer. */
  taxiLinks?: boolean;
  /** The notification bar above the menu (home page). */
  notice?: React.ReactNode;
}) {
  return (
    <>
      <a
        href="#content"
        className="sr-only z-50 rounded-full bg-ink px-5 py-3 text-fog focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Skip to content
      </a>
      {notice}
      <SiteHeader section={section} underNotice={Boolean(notice)} />
      <main id="content">{children}</main>
      {taxiLinks ? <TaxiLinks /> : null}
      <SiteFooter />
      <ContactDock primary={dockAction} />
      <WhatsAppPageMessage />
      {enquiry ? (
        <EnquiryDialog title="Send Enquiry">
          <EnquirySection inDialog />
        </EnquiryDialog>
      ) : null}
      <MotionDirector />
      <HashFreeLinks />
      <EditPageButton />
    </>
  );
}
