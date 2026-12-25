/**
 * The breadcrumb trail every page draws: its steps, "›" between them, then the page itself.
 * One look everywhere: small normal letters, close together (client request, 25 Dec 2026; it
 * was small capitals); pages only change its colours to suit their background.
 * A trail too long for a phone's line shows "Home › … › This page" there (BreadcrumbMiddle); all
 * its steps stay in the HTML, and in Google's BreadcrumbList.
 * The steps come from features/breadcrumbs (built from how content is linked); each page
 * only styles it to sit on its own background.
 */
import { resolveSitePath } from "@/content/routes";
import { BreadcrumbMiddle } from "./breadcrumb-middle";

/** About how many letters fit on one line of a small phone. */
const PHONE_LINE = 42;

/** A step; without `href` it is plain text (no page there yet). */
export type TrailStep = { label: string; href?: string };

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
  const steps = trail.map((c) => ({ label: c.label, href: c.href && resolveSitePath(c.href) }));
  const length = [...steps.map((s) => s.label), current].join(" › ").length;
  const collapse = steps.length > 1 && length > PHONE_LINE;
  const shown = collapse ? steps.slice(0, 1) : steps;
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className={`text-[0.8rem] leading-snug ${stepsClassName}`}>
        {shown.map((s) => (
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
        {collapse ? <BreadcrumbMiddle steps={steps.slice(1)} linkClassName={linkClassName} /> : null}
        <li aria-current="page" className={`inline ${currentClassName}`}>
          {current}
        </li>
      </ol>
    </nav>
  );
}
