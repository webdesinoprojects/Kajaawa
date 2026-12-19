import { home } from "@/content/home";
import { getContact } from "@/features/settings/server/settings.service";
import { MailIcon, PhoneIcon, WhatsAppIcon } from "@/ui/icons";
import { EnquiryForm, type EnquiryFormContext, type EnquiryFormCopy } from "./enquiry-form";

type EnquirySectionProps = {
  /** Heading from the source page ("Query Form" on the homepage, "Package Query Form" on tours). */
  title?: string;
  context?: EnquiryFormContext;
  /** Tighter spacing and a smaller heading when shown inside the enquiry popup. */
  inDialog?: boolean;
  /** Shown above the contact lines (the popup puts the chosen package here). On phones it replaces them. */
  summary?: React.ReactNode;
};

export async function EnquirySection({ title, context, inDialog = false, summary }: EnquirySectionProps = {}) {
  const { enquiry } = home;
  const contact = await getContact();

  const copy: EnquiryFormCopy = {
    labels: enquiry.labels,
    placeholders: enquiry.placeholders,
    submitLabel: enquiry.submitLabel,
    honeypotLabel: enquiry.honeypotLabel,
    fallback: { label: contact.whatsapp.label, value: contact.whatsapp.value, href: contact.whatsappQueryHref },
  };

  const lines = [
    { ...contact.call, Icon: PhoneIcon, wa: false },
    // WhatsApp names the page in its message when tapped (whatsapp-page-message.tsx).
    { ...contact.whatsapp, href: contact.whatsappQueryHref, Icon: WhatsAppIcon, wa: true },
    { ...contact.email, Icon: MailIcon, wa: false },
  ];

  return (
    <section
      id="enquiry"
      aria-labelledby="enquiry-title"
      className={inDialog ? "px-5 pt-5 md:px-8 md:pt-9" : "scroll-mt-24 py-14 md:py-20"}
    >
      <div className={inDialog ? "grid gap-6 lg:grid-cols-12 lg:gap-10" : "wrap grid gap-10 lg:grid-cols-12"}>
        <div className={inDialog ? "flex flex-col gap-5 lg:col-span-5" : "flex flex-col gap-10 lg:col-span-5"}>
          <h2
            id="enquiry-title"
            data-motion={inDialog ? undefined : "lines"}
            className={`font-display font-bold tracking-[-0.04em] uppercase ${inDialog ? "hidden pr-14 text-title md:block" : "text-display"}`}
          >
            {title ?? enquiry.formTitle}
          </h2>
          {summary}
          {/* In the popup on phones the contact lines shrink to a row of icon buttons, or give way to the summary. */}
          <ul className={inDialog ? `${summary ? "hidden md:flex" : "flex"} gap-3 md:flex-col md:gap-4` : "flex flex-col gap-4"}>
            {lines.map(({ label, value, href, Icon, wa }) => (
              <li key={label} data-motion={inDialog ? undefined : "rise"}>
                <a
                  href={href}
                  {...(wa ? { "data-wa-page": "", target: "_blank", rel: "noreferrer noopener" } : {})}
                  aria-label={inDialog ? `${label} ${value}` : undefined}
                  className="group flex items-center gap-4"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-cloud text-xl transition-colors group-hover:bg-ink group-hover:text-fog">
                    <Icon />
                  </span>
                  <span className={inDialog ? "hidden flex-col md:flex" : "flex flex-col"}>
                    <span className="label text-moss">{label}</span>
                    <span className="font-mono text-[0.95rem] tabular-nums">{value}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative lg:col-span-7">
          <EnquiryForm copy={copy} context={context} compact={inDialog} />
        </div>
      </div>
    </section>
  );
}
