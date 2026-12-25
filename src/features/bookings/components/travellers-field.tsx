"use client";

/**
 * The booking form's one "Travellers" box: shows "2 adults, 1 kid" and opens a small panel with
 * just Adults and Kids, their ages, "Minimum: 1, Maximum: 15" and − / + (client request, 25 Dec
 * 2026). The rows come from `guestRows` (features/experiences/pricing.ts). The price follows
 * every tap; Apply only closes the panel.
 */
import * as Popover from "@radix-ui/react-popover";
import type { GuestRow } from "@/features/experiences/pricing";
import { ChevronDownIcon, MinusIcon, PlusIcon, UserIcon } from "@/ui/icons";

const BUTTON =
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-river/50 text-river transition-colors hover:border-river hover:bg-river hover:text-fog disabled:pointer-events-none disabled:opacity-30";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function TravellersField({
  id,
  rows,
  total,
  values,
  onChange,
  error,
}: {
  id: string;
  rows: GuestRow[];
  /** The most people together; null when only each row has a limit. */
  total: number | null;
  values: Record<GuestRow["key"], number>;
  onChange: (key: GuestRow["key"], n: number) => void;
  error?: string;
}) {
  const people = values.adults + values.children;
  const full = total !== null && people >= total;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Popover.Root>
        <Popover.Trigger
          id={id}
          aria-label={`Travellers: ${plural(values.adults, "adult", "adults")}, ${plural(values.children, "kid", "kids")}`}
          aria-describedby={error ? `${id}-err` : undefined}
          data-invalid={error ? "" : undefined}
          className="group flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-ink/15 bg-cloud px-3.5 py-3 text-left text-[0.98rem] transition-colors focus:border-ink focus:outline-none data-invalid:border-alert data-[state=open]:border-ink"
        >
          <span className="flex min-w-0 items-center gap-2">
            <UserIcon className="shrink-0 text-moss" />
            <span className="truncate">
              {plural(values.adults, "adult", "adults")}
              {values.children ? `, ${plural(values.children, "kid", "kids")}` : ""}
            </span>
          </span>
          <ChevronDownIcon className="shrink-0 text-moss transition-transform group-data-[state=open]:rotate-180" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={6}
            collisionPadding={12}
            aria-label="Travellers"
            className="z-[70] flex max-h-[var(--radix-popover-content-available-height)] w-[min(21rem,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto rounded-xl border border-ink/10 bg-white p-4 text-ink shadow-[0_24px_60px_-20px_rgb(8_44_41/0.5)] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]"
          >
            {total !== null ? <p className="text-[0.85rem] text-moss">Select up to {plural(total, "traveller", "travellers")} in total.</p> : null}
            {rows.map((r) => {
              const value = values[r.key];
              return (
                <div key={r.key} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span id={`${id}-${r.key}`} className="text-[0.95rem] font-semibold">
                      {r.label}
                    </span>
                    <span className="text-[0.78rem] text-moss tabular-nums">
                      Minimum: {r.min}, Maximum: {r.max}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5" role="group" aria-labelledby={`${id}-${r.key}`}>
                    <button type="button" aria-label={`Fewer: ${r.label}`} disabled={value <= r.min} onClick={() => onChange(r.key, value - 1)} className={BUTTON}>
                      <MinusIcon />
                    </button>
                    <output aria-live="polite" className="w-7 text-center text-[1rem] font-medium tabular-nums">
                      {value}
                    </output>
                    <button type="button" aria-label={`More: ${r.label}`} disabled={value >= r.max || full} onClick={() => onChange(r.key, value + 1)} className={BUTTON}>
                      <PlusIcon />
                    </button>
                  </span>
                </div>
              );
            })}
            <Popover.Close className="cursor-pointer rounded-lg bg-mandarin py-2.5 font-display font-semibold text-ink transition-transform hover:-translate-y-px">Apply</Popover.Close>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-[0.82rem] text-alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
