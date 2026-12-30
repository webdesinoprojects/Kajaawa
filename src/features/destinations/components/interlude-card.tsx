import { ArrowRightIcon } from "@/ui/icons";

/** After this many cards, on the Tours and Things to do pages. */
export const INTERLUDE_AFTER = 5;
export type Interlude = { title: string; text: string; cta: string };

/** The dark box between the cards of a destination's Tours and Things to do pages. */
export function InterludeCard({ interlude }: { interlude: Interlude }) {
  return (
    <aside className="relative flex h-full min-h-[22rem] flex-col justify-between gap-8 overflow-hidden rounded-xl bg-river-deep p-7 text-fog">
      {/* Contour lines, drawn once — a quiet nod to the hills. */}
      <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -right-16 -bottom-16 size-72 text-jade/15">
        {[90, 72, 54, 36, 18].map((r) => (
          <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="currentColor" strokeWidth="1" />
        ))}
      </svg>
      <div className="relative flex flex-col gap-4">
        <p className="font-display text-[1.6rem] leading-[1.08] font-bold tracking-[-0.02em]">{interlude.title}</p>
        <p className="text-[0.92rem] leading-relaxed text-fog/70">{interlude.text}</p>
      </div>
      {interlude.cta ? (
        <a
          href="#enquiry"
          className="group relative inline-flex items-center justify-between gap-3 self-start rounded-full bg-mandarin py-2 pr-2 pl-5 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px"
        >
          {interlude.cta}
          <span className="grid size-9 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
            <ArrowRightIcon />
          </span>
        </a>
      ) : null}
    </aside>
  );
}
