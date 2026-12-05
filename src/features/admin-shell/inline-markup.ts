/**
 * Text with bold and links, as one editable string. Safe for the browser.
 *
 * The content stores formatted text as "runs": [{ text, bold?, href? }, …]. The
 * block editor shows it as plain text with two marks people already know:
 *
 *   **bold words**              bold
 *   [link text](/tours/x/)      a link (also https://…, mailto:…, tel:…, #…)
 *
 * A backslash keeps the next character as it is (\*\* for two stars). Brackets that
 * aren't followed by a link address stay plain text, so "[5]" needs nothing.
 *
 * runsToMarkup → markupToRuns gives back the same text and formatting; neighbouring
 * runs with the same formatting come back as one, and empty runs are dropped (the
 * page looks the same).
 */

export type Run = { text: string; bold?: boolean; href?: string };

/** What counts as a link address (the same rule the content schemas check). */
const LINK = /^(?:\/|#|https?:\/\/|mailto:|tel:)/i;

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

const escapeText = (text: string) => text.replace(/\\/g, "\\\\").replace(/\*\*/g, "\\*\\*").replace(/\]\(/g, "\\](");

export function runsToMarkup(runs: readonly Run[]): string {
  return normalizeRuns(runs)
    .map((r) => {
      const inner = r.href !== undefined ? `[${escapeText(r.text)}](${r.href})` : escapeText(r.text);
      return r.bold ? `**${inner}**` : inner;
    })
    .join("");
}

export function markupToRuns(markup: string): Run[] {
  const runs: Run[] = [];
  let bold = false;
  let buf = "";
  const flush = () => {
    if (buf) runs.push({ text: buf, ...(bold && { bold: true }) });
    buf = "";
  };

  for (let i = 0; i < markup.length; ) {
    const ch = markup[i]!;
    if (ch === "\\" && i + 1 < markup.length) {
      buf += markup[i + 1];
      i += 2;
      continue;
    }
    if (ch === "*" && markup[i + 1] === "*") {
      flush();
      bold = !bold;
      i += 2;
      continue;
    }
    if (ch === "[") {
      const link = readLink(markup, i);
      if (link) {
        flush();
        if (link.text) runs.push({ text: link.text, ...(bold && { bold: true }), href: link.href });
        i = link.end;
        continue;
      }
    }
    buf += ch;
    i++;
  }
  flush();
  return normalizeRuns(runs);
}

/** `[text](address)` starting at `start`, or null if it isn't one (then "[" is plain text). */
function readLink(s: string, start: number): { text: string; href: string; end: number } | null {
  let text = "";
  let i = start + 1;
  while (i < s.length) {
    const ch = s[i]!;
    if (ch === "\\" && i + 1 < s.length) {
      text += s[i + 1];
      i += 2;
      continue;
    }
    if (ch === "]" && s[i + 1] === "(") break;
    if (ch === "\n") return null;
    text += ch;
    i++;
  }
  if (i >= s.length) return null;
  const close = s.indexOf(")", i + 2);
  if (close < 0) return null;
  const href = s.slice(i + 2, close);
  if (!LINK.test(href) || /\s/.test(href)) return null;
  return { text, href, end: close + 1 };
}
