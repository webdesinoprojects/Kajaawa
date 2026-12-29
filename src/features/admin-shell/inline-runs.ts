/**
 * Text with bold and links, as the content stores it: "runs", [{ text, bold?, href? }, …].
 * Safe for the browser.
 */
export type Run = { text: string; bold?: boolean; href?: string };

/** What counts as a link address (the same rule the content schemas check). */
export const LINK_ADDRESS = /^(?:\/|#|https?:\/\/|mailto:|tel:)/i;

/** Joins neighbours with the same formatting and drops empty text. */
export function normalizeRuns(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const prev = out[out.length - 1];
    if (prev && Boolean(prev.bold) === Boolean(r.bold) && prev.href === r.href) {
      prev.text += r.text;
      continue;
    }
    out.push({ text: r.text, ...(r.bold && { bold: true }), ...(r.href !== undefined && { href: r.href }) });
  }
  return out;
}

/** An address as staff type it: "www.x.com" is a website, "a@b.com" an email, "+91 98…" a phone number. */
export function linkAddress(typed: string): string {
  const t = typed.trim();
  if (!t || LINK_ADDRESS.test(t)) return t;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(t)) return `mailto:${t}`;
  if (/^\+?[\d\s()-]{7,}$/.test(t)) return `tel:${t.replace(/[^\d+]/g, "")}`;
  return `https://${t}`;
}
