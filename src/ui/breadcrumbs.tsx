/**
 * The breadcrumb trail every page draws: its steps, "›" between them, then the page itself.
 * One look everywhere: small capitals (the `label` style), as most pages had (client request,
 * 21 Dec 2026); pages only change its colours to suit their background.
 * The steps come from features/breadcrumbs (built from how content is linked); each page
 * only styles it to sit on its own background.
 */
import { resolveSitePath } from "@/content/routes";

/** A step; without `href` it is plain text (no page there yet). */
export type TrailStep = { label: string; href?: string };

export function Breadcrumbs({
  trail,
  current,
  className,
  listClassName = "flex flex-wrap items-center gap-2 label text-moss",
  linkClassName = "transition-colors hover:text-ink",
  currentClassName = "text-ink",
}: {
  trail: readonly TrailStep[];
  /** The page itself, last and not a link. */
  current: string;
  /** On the <nav>. */
  className?: string;
  /** On the list: layout, size and the steps' colour. */
  listClassName?: string;
  linkClassName?: string;
  currentClassName?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className={listClassName}>
        {trail.map((c) => (
          <li key={`${c.label}-${c.href ?? ""}`} className="flex items-center gap-2">
            {c.href ? (
              <a href={resolveSitePath(c.href)} className={linkClassName}>
                {c.label}
              </a>
            ) : (
              <span>{c.label}</span>
            )}
            <span aria-hidden="true">›</span>
          </li>
        ))}
        <li aria-current="page" className={currentClassName}>
          {current}
        </li>
      </ol>
    </nav>
  );
}
