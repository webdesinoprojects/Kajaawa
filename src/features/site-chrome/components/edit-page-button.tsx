"use client";

/**
 * "Edit this page" for logged-in staff (client request, 21 Dec 2026): a small pill in the
 * bottom-left corner that opens this page's admin editor in a new tab.
 *
 * The public pages are the same for everyone (built ahead, so they stay fast), so the
 * button is added in the browser: only when the staff note (STAFF_HINT_COOKIE) is there
 * does the page ask the admin API which editor matches this address. Visitors have no
 * note, send nothing and see nothing. The API checks the real login and the person's
 * permissions; no editor, or no right to edit it, means no button.
 */
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ADMIN_API, STAFF_HINT_COOKIE } from "@/config/admin";
import { PenIcon } from "@/ui/icons";

type Link = { href: string; label: string };

const hasStaffNote = () => document.cookie.split(";").some((c) => c.trim() === `${STAFF_HINT_COOKIE}=1`);

function Button() {
  const pathname = usePathname();
  const [link, setLink] = useState<{ path: string; link: Link } | null>(null);

  useEffect(() => {
    if (!hasStaffNote()) return;
    const ask = new AbortController();
    fetch(`${ADMIN_API}/edit-link/?path=${encodeURIComponent(pathname)}`, { signal: ask.signal, credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { data?: { link: Link | null } } | null) => {
        const found = body?.data?.link;
        setLink(found ? { path: pathname, link: found } : null);
      })
      .catch(() => {});
    return () => ask.abort();
  }, [pathname]);

  // Only the answer for the page on screen (not the one just left).
  if (!link || link.path !== pathname) return null;
  return (
    <a
      href={link.link.href}
      target="_blank"
      rel="noopener"
      className="fixed left-3 z-40 inline-flex items-center gap-2 rounded-full bg-ink py-2 pr-4 pl-3 font-display text-[0.85rem] font-semibold text-fog shadow-[0_10px_30px_-10px_rgb(8_44_41/0.7)] transition-colors hover:bg-river bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 md:left-6"
    >
      <PenIcon aria-hidden="true" className="size-4" />
      {link.link.label}
    </a>
  );
}

export function EditPageButton() {
  return (
    <Suspense fallback={null}>
      <Button />
    </Suspense>
  );
}
