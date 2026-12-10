import "server-only";
import { LOGIN_CODE } from "@/config/account";
import { siteConfig } from "@/config/site";
import type { EmailMessage } from "../send-email";
import { escapeHtml, phoneLinks } from "./layout";

/**
 * The customer's login code (CUSTOMER_ACCOUNTS.md, Phase 2). The same code logs in from
 * "My bookings" and confirms the email inside a booking form.
 *
 * Decided 10 Dec 2026: the code is at the START of the subject ("482913 is your Kajaawa
 * code"), so a phone notification shows it and Gmail offers its "Copy" button without the
 * customer leaving the booking. Plain HTML with inline styles, like the other templates.
 */

/** The office's numbers, for the help line. Left out when they couldn't be read. */
export type LoginCodeContact = { phone: string; whatsapp: string };

export function loginCodeEmail(code: string, contact: LoginCodeContact | null): EmailMessage {
  const name = siteConfig.name;
  const site = siteConfig.url.replace(/^https?:\/\//, "");
  const minutes = LOGIN_CODE.validMinutes;
  const spaced = code.split("").join(" ");

  const help = contact
    ? {
        html: `Questions? Call <a href="${escapeHtml(phoneLinks(contact.phone).tel)}" style="color:#0f5f57;">${escapeHtml(contact.phone)}</a> or <a href="${escapeHtml(phoneLinks(contact.whatsapp).whatsapp)}" style="color:#0f5f57;">WhatsApp us</a> · <a href="${escapeHtml(siteConfig.url)}" style="color:#0f5f57;">${escapeHtml(site)}</a>`,
        text: `Questions? Call ${contact.phone} or WhatsApp ${contact.whatsapp} · ${site}`,
      }
    : { html: `<a href="${escapeHtml(siteConfig.url)}" style="color:#0f5f57;">${escapeHtml(site)}</a>`, text: site };

  // Hidden preview line: what inboxes show next to the subject.
  const preview = `Use it within ${minutes} minutes. Don't share it with anyone.`;

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(code)} is your ${escapeHtml(name)} code</title></head>
<body style="margin:0;padding:24px 12px;background:#f3f6f5;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#13201e;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preview)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:8px;">
    <tr><td style="padding:28px 28px 0;">
      <p style="margin:0 0 18px;font-size:13px;font-weight:700;letter-spacing:1px;color:#0f5f57;">${escapeHtml(name.toUpperCase())}</p>
      <h1 style="margin:0 0 8px;font-size:21px;line-height:1.3;color:#13201e;">Your ${escapeHtml(name)} code</h1>
      <p style="margin:0 0 22px;color:#40514e;">Use this code to log in or to confirm your booking.</p>
    </td></tr>
    <tr><td style="padding:0 28px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td align="center" style="padding:18px 12px;background:#eef4f2;border-radius:8px;font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#13201e;">${escapeHtml(code)}</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:22px 28px 0;color:#40514e;">
      <p style="margin:0 0 12px;">It works for <strong>${minutes} minutes</strong>. Don't share it with anyone: ${escapeHtml(name)} staff will never ask for it.</p>
      <p style="margin:0;">Didn't ask for a code? Ignore this email. Nobody can log in without it.</p>
    </td></tr>
    <tr><td style="padding:22px 28px 28px;">
      <p style="margin:0;padding-top:16px;border-top:1px solid #e4ebe9;font-size:13px;color:#6b7a77;">${help.html}</p>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    `Your ${name} code`,
    "",
    "Use this code to log in or to confirm your booking.",
    "",
    `    ${spaced}`,
    "",
    `It works for ${minutes} minutes. Don't share it with anyone: ${name} staff will never ask for it.`,
    "Didn't ask for a code? Ignore this email. Nobody can log in without it.",
    "",
    help.text,
  ].join("\n");

  return { subject: `${code} is your ${name} code`, html, text };
}
