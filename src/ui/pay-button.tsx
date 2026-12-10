"use client";

/**
 * The Pay button of every booking form. It reacts to a hover (lifts, gets a soft shadow),
 * to a press (sinks), and while the payment page is opening it shows a spinner, so the
 * visitor always sees that the click was received.
 */
export function PayButton({
  busy,
  busyLabel = "Opening payment…",
  tone = "mandarin",
  className = "",
  children,
  disabled,
}: {
  busy: boolean;
  busyLabel?: string;
  tone?: "mandarin" | "ink";
  className?: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      aria-busy={busy}
      className={`inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 font-display font-semibold shadow-[0_0_0_0_transparent] transition-[translate,scale,box-shadow,filter] duration-200 ease-out-expo hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-10px_rgb(8_44_41/0.55)] hover:brightness-95 focus-visible:-translate-y-0.5 active:translate-y-0 active:scale-[0.96] active:shadow-none disabled:cursor-wait disabled:opacity-70 disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:active:scale-100 ${
        tone === "ink" ? "bg-ink text-fog" : "bg-mandarin text-ink"
      } ${className}`}
    >
      {busy ? (
        <>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[1.1em] animate-spin">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.25" />
            <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          {busyLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
