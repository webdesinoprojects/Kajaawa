/**
 * "Did you mean …@gmail.com?" under the booking email (client decision, 18 Dec 2026): booking
 * needs no email code, so a typo in a common address ("gmial.com", "gmail.con") is caught
 * before paying. Only well-known providers are suggested; anything else is left alone.
 * Pure; safe for the browser.
 */

const DOMAINS = [
  "gmail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.in",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "rediffmail.com",
  "protonmail.com",
  "proton.me",
  "aol.com",
  "zoho.com",
];

/** Real providers close to the ones above, never "corrected" ("mail.com" isn't a gmail typo). */
const ALSO_REAL = ["mail.com", "email.com", "ymail.com", "gmx.com", "gmx.net", "me.com", "mac.com", "msn.com", "live.in", "outlook.in", "hotmail.co.uk", "yahoo.co.uk", "yahoo.ca", "aol.in", "zoho.in"];

/** Edits (insert, delete, change, swap two neighbours) to turn `a` into `b`. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/** The address with its provider's name fixed, or null when it looks right (or isn't a known one). */
export function suggestEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return null;
  const domain = email.slice(at + 1);
  if (domain.length < 4 || DOMAINS.includes(domain) || ALSO_REAL.includes(domain)) return null;
  let best: { domain: string; d: number } | null = null;
  for (const known of DOMAINS) {
    const d = distance(domain, known);
    if (!best || d < best.d) best = { domain: known, d };
  }
  // One or two small slips ("gmial.com", "gmail.co"); further off is likely another provider.
  return best && best.d <= 2 ? `${email.slice(0, at)}@${best.domain}` : null;
}

/** Same check as the server's: something@something.something. */
export const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
