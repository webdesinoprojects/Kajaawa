import { home } from "@/content/home";
import { getContact } from "@/features/settings/server/settings.service";
import { PhoneIcon, WhatsAppIcon } from "@/ui/icons";

/**
 * The original site's sticky bar (Send Enquiry · WhatsApp · Call).
 * Phones: full-width bar above the home indicator. Tablet/desktop: a compact
 * pill at the bottom right (smaller on short screens, so it clears the cards), so the enquiry form is one click away on every page.
 * `primary` replaces the "Send Enquiry" button (experience pages use a
 * package-aware one); `null` leaves it out.
 */
export async function ContactDock({ primary }: { primary?: React.ReactNode } = {}) {
  const { enquiry } = home;
  const contact = await getContact();
  // `null`: no main button (cab pages book through the booking box), just WhatsApp and Call.
  const iconsOnly = primary === null;
  const icon = `grid h-12 place-items-center rounded-full bg-white/10 text-2xl transition-colors hover:bg-jade hover:text-river-deep ${iconsOnly ? "flex-1 md:w-12 md:flex-none short:w-10" : "w-12 short:w-10"}`;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 md:inset-x-auto md:right-6 md:bottom-6 short:right-3 short:bottom-2"
      style={{
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        paddingLeft: "max(0px, env(safe-area-inset-left, 0px))",
        paddingRight: "max(0px, env(safe-area-inset-right, 0px))",
      }}
    >
      <div className="flex items-stretch gap-2 border-t border-white/10 bg-river-deep/95 p-2 text-cloud backdrop-blur-md md:rounded-full md:border-0 md:shadow-[0_12px_40px_-12px_rgb(8_44_41/0.6)] short:p-1.5 short:[&>a]:h-10 short:[&>a]:py-0">
        {iconsOnly ? null : primary ?? (
          <a
            href="#enquiry"
            className="flex flex-1 items-center justify-center rounded-full bg-mandarin px-5 py-3 font-display text-base font-semibold text-ink transition-colors hover:bg-jade md:flex-none md:px-6"
          >
            {enquiry.stickyButtonLabel}
          </a>
        )}
        <a
          href={contact.whatsappQueryHref}
          // The message names this page when tapped (whatsapp-page-message.tsx).
          data-wa-page=""
          target="_blank"
          rel="noreferrer noopener"
          className={icon}
        >
          <WhatsAppIcon title={`${contact.whatsapp.label} ${contact.whatsapp.value}`} />
        </a>
        <a
          href={contact.call.href}
          className={icon}
        >
          <PhoneIcon title={`${contact.call.label} ${contact.call.value}`} />
        </a>
      </div>
    </div>
  );
}
