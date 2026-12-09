/** The links made from the contact details: tel:, WhatsApp and mailto. Safe for the browser. */
import type { SiteSettings } from "./schema";

const digits = (phone: string) => phone.replace(/\D/g, "");

export function contactLinks({ contact }: SiteSettings) {
  const whatsappHref = `https://wa.me/${digits(contact.whatsapp)}`;
  return {
    call: { label: "Call Us:", value: contact.phone, href: `tel:+${digits(contact.phone)}` },
    whatsapp: { label: "WhatsApp Us:", value: contact.whatsapp, href: whatsappHref },
    email: { label: "Email Us:", value: contact.email, href: `mailto:${contact.email}` },
    /** WhatsApp with the old site's opening words (the floating button and the forms). */
    whatsappQueryHref: `${whatsappHref}?text=I have a query regarding:`,
    /** The number the cab booking box shows and opens. */
    booking: { phone: contact.phone, whatsapp: digits(contact.whatsapp) },
  };
}
