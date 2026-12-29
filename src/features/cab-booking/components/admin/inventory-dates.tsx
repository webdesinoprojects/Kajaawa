"use client";

/**
 * Cab inventory's dates: Earlier, a first day, Later. Only the numbers change; the page stays
 * where it is (client request, 29 Dec 2026: every click jumped to the top). Next draws the page's
 * loading boxes while the new dates are read, which shortens it, so where these buttons were on
 * the screen is remembered and put back when they are drawn again.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { shiftIsoDate } from "@/ui/business-date";
import { INVENTORY_DAYS } from "../../cab-inventory.types";

/** How far from the top of the screen the buttons were when one was clicked, and when; null = nothing to put back. */
let held: { top: number; at: number } | null = null;
/** A click whose dates never came (an error, another page opened) isn't put back later. */
const HOLD_MS = 20_000;

export function InventoryDates({ path, city, from, today }: { path: string; city: string; from: string; today: string }) {
  const router = useRouter();
  const row = useRef<HTMLDivElement>(null);
  const href = (day: string) => `${path}?city=${city}${day && day !== today ? `&from=${day}` : ""}`;

  useLayoutEffect(() => {
    if (held && row.current && Date.now() - held.at < HOLD_MS) {
      window.scrollBy({ top: row.current.getBoundingClientRect().top - held.top, behavior: "instant" });
    }
    held = null;
  }, []);

  const hold = () => {
    held = row.current ? { top: row.current.getBoundingClientRect().top, at: Date.now() } : null;
  };

  return (
    <div ref={row} className="flex flex-wrap items-center gap-2">
      <Link href={href(shiftIsoDate(from, { days: -INVENTORY_DAYS }))} scroll={false} onNavigate={hold} className={secondaryButton}>
        ← Earlier
      </Link>
      {/* A plain GET form: works without script too, and the date stays in the address. */}
      <form
        action={path}
        onSubmit={(e) => {
          e.preventDefault();
          const day = String(new FormData(e.currentTarget).get("from") ?? "");
          if (day === from) return;
          hold();
          router.push(href(day), { scroll: false });
        }}
        className="flex items-center gap-2"
      >
        <input type="hidden" name="city" value={city} />
        <label htmlFor="inv-from" className="sr-only">
          First day shown
        </label>
        <input id="inv-from" type="date" name="from" defaultValue={from} className={`${inputClass()} h-11! w-auto! px-3!`} />
        <button type="submit" className={secondaryButton}>
          Show
        </button>
      </form>
      <Link href={href(shiftIsoDate(from, { days: INVENTORY_DAYS }))} scroll={false} onNavigate={hold} className={secondaryButton}>
        Later →
      </Link>
      {from !== today ? (
        <Link href={href(today)} scroll={false} onNavigate={hold} className="px-2 text-[0.9rem] text-river underline-offset-4 hover:underline">
          Back to today
        </Link>
      ) : null}
    </div>
  );
}
