"use client";

/**
 * The middle steps of a breadcrumb too long for one line on a phone (client request, 25 Dec
 * 2026): "Home › … › This page". Every step is always in the HTML; on phones they are only
 * hidden until "…" is tapped. From tablet up they always show and there is no "…".
 */
import { useEffect, useRef, useState } from "react";

export function BreadcrumbMiddle({ steps, linkClassName }: { steps: { label: string; href?: string }[]; linkClassName: string }) {
  const [open, setOpen] = useState(false);
  const first = useRef<HTMLAnchorElement>(null);
  // "…" is gone once tapped, so the keyboard goes on from the first step it showed.
  useEffect(() => {
    if (open) first.current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      {open ? null : (
        <li className="inline md:hidden">
          <button
            type="button"
            aria-expanded={false}
            aria-label="Show the hidden breadcrumb links"
            onClick={() => setOpen(true)}
            className={`-my-2 cursor-pointer rounded-md px-2 py-2 font-semibold ${linkClassName}`}
          >
            …
          </button>
          <span aria-hidden="true" className="mr-0.5">›</span>{" "}
        </li>
      )}
      {steps.map((s, i) => (
        <li key={`${s.label}-${s.href ?? ""}`} className={open ? "inline" : "hidden md:inline"}>
          {s.href ? (
            <a ref={i === 0 ? first : undefined} href={s.href} className={linkClassName}>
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
    </>
  );
}
