"use client";

import { ENQUIRY_PREFILL_EVENT } from "@/features/enquiry/components/enquiry-form";

/**
 * A listing card's "Send query" button: opens the enquiry popup on the same page (the
 * dialog opens for any same-page `#enquiry` link) with the tour's name already in the
 * message, instead of leaving for the tour's own page.
 */
export function EnquireLink({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <a
      href="#enquiry"
      className={className}
      onClick={() =>
        window.dispatchEvent(new CustomEvent(ENQUIRY_PREFILL_EVENT, { detail: { message: `Hi, I'd like to know more about "${title}".` } }))
      }
    >
      {children}
    </a>
  );
}
