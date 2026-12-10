/**
 * The small tag that tells the admin whether a page is a Tour or an Experience. Both look the
 * same on the website and share /tours/<slug>/, so this tag is how they are told apart.
 */
export function ContentTypeTag({ kind }: { kind: "tour" | "experience" }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[0.72rem] font-semibold tracking-wide uppercase ${
        kind === "tour" ? "bg-river/12 text-river" : "bg-mandarin/15 text-[#07743f]"
      }`}
    >
      {kind === "tour" ? "Tour" : "Experience"}
    </span>
  );
}
