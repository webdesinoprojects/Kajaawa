/**
 * The breadcrumb trail every page draws: its steps, "›" between them, then the page itself.
 * One look everywhere: small normal letters, close together (client request, 25 Dec 2026; it
 * was small capitals); pages only change its colours to suit their background.
 * On a phone it is always one line: whole when it fits; otherwise one step hides behind "…"
 * (BreadcrumbMiddle), and with a trail too long even for that, the line scrolls sideways (client
 * requests, 30 and 31 Dec 2026). All its steps stay in the HTML, and in Google's BreadcrumbList.
 * The steps come from features/breadcrumbs (built from how content is linked); each page
 * only styles it to sit on its own background.
 */
import { resolveSitePath } from "@/content/routes";
import { BreadcrumbMiddle } from "./breadcrumb-middle";
import { MAX_HIDDEN } from "./breadcrumb-fit";

/** About how many letters fit on one line of a phone: the first guess, before real widths. */
const PHONE_LINE = 50;

/** How many middle steps probably hide on a phone, so the line rarely changes once measured. */
function guessHidden(labels: string[], hiddenWhenLong: number): number {
  const middle = labels.slice(1, -1);
  const fits = (hide: number) => [labels[0], ...(hide ? ["…"] : []), ...middle.slice(hide), labels.at(-1)].join(" › ").length <= PHONE_LINE;
  let hide = 0;
  while (hide < Math.min(MAX_HIDDEN, middle.length) && !fits(hide)) hide += 1;
  return fits(hide) ? hide : hiddenWhenLong;
}

/** A step; without `href` it is plain text (no page there yet). `scrollTo`: the section its page opens at. */
export type TrailStep = { label: string; href?: string; scrollTo?: string };

export function Breadcrumbs({
  trail,
  current,
  className,
  stepsClassName = "text-moss",
  linkClassName = "transition-colors hover:text-ink",
  currentClassName = "text-ink",
}: {
  trail: readonly TrailStep[];
  /** The page itself, last and not a link. */
  current: string;
  /** On the <nav>. */
  className?: string;
  /** The steps' colour. */
  stepsClassName?: string;
  linkClassName?: string;
  currentClassName?: string;
}) {
  const steps = trail.map((c) => ({ label: c.label, href: c.href && resolveSitePath(c.href), scrollTo: c.scrollTo }));
  const middle = steps.slice(1);
  // Too long for one line even so: only "Destinations" hides, and the line scrolls.
  const hiddenWhenLong = trail[1]?.href === "/destinations/" ? 1 : 0;
  return (
    <nav aria-label="Breadcrumb" className={className}>
      {/* On a phone the scrolling line runs to the screen's edges. `contain` keeps a long title
          from widening the page; the vertical padding leaves room for the "…" button. */}
      <ol
        className={`scrollbar-none text-[0.8rem] leading-snug max-md:-mx-(--gutter-x) max-md:-my-2 max-md:overflow-x-auto max-md:px-(--gutter-x) max-md:py-2 max-md:whitespace-nowrap max-md:contain-inline-size ${stepsClassName}`}
      >
        {steps.slice(0, 1).map((s) => (
          <li key={`${s.label}-${s.href ?? ""}`} className="inline">
            {s.href ? (
              <a href={s.href} className={linkClassName}>
                {s.label}
              </a>
            ) : (
              <span>{s.label}</span>
            )}
            <span aria-hidden="true" className="mr-0.5 ml-1.5">
              ›
            </span>{" "}
          </li>
        ))}
        {middle.length ? (
          <BreadcrumbMiddle
            steps={middle}
            initialHidden={guessHidden([...steps.map((s) => s.label), current], hiddenWhenLong)}
            hiddenWhenLong={hiddenWhenLong}
            linkClassName={linkClassName}
          />
        ) : null}
        <li aria-current="page" className={`inline ${currentClassName}`}>
          {current}
        </li>
      </ol>
    </nav>
  );
}
