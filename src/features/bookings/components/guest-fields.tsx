"use client";

/**
 * The Adults and Children boxes, the same in every booking form (tours and experiences).
 * A box can be emptied while typing: `guestCount` reads that as 0, so the price and the
 * Pay button never break (an empty Adults box is caught when Pay is pressed).
 */
import { useState } from "react";

const INPUT = "w-full rounded-lg border border-ink/15 bg-fog px-3.5 py-3 text-[0.98rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";

/** A box's number: empty or not a number counts as 0, never less than 0. */
export const guestCount = (n: number) => (Number.isFinite(n) ? Math.max(Math.trunc(n), 0) : 0);

/** The two boxes' values. Raw (NaN while a box is empty); use `guestCount` for maths. */
export function useGuests(initial: { adults: number; children: number }) {
  const [adults, setAdults] = useState(initial.adults);
  const [children, setChildren] = useState(initial.children);
  return { adults, children, setAdults, setChildren };
}

/** The checks every form runs before Pay: at least 1 adult, whole numbers, each limit. */
export function checkGuests(guests: { adults: number; children: number }, max: { adults?: number | null; children?: number | null } = {}): Record<string, string> {
  const errors: Record<string, string> = {};
  const { adults } = guests;
  const children = Number.isNaN(guests.children) ? 0 : guests.children;
  if (!Number.isInteger(adults) || adults < 1) errors.adults = "At least 1 adult.";
  else if (max.adults != null && adults > max.adults) errors.adults = `Up to ${max.adults} adults online. For a bigger group, please call us.`;
  if (!Number.isInteger(children) || children < 0) errors.children = "Enter 0 or more.";
  else if (max.children != null && children > max.children) errors.children = `Up to ${max.children} children online. For a bigger group, please call us.`;
  return errors;
}

export function GuestFields({
  idPrefix,
  guests,
  max = {},
  errors,
  childHint,
}: {
  /** Keeps ids unique per form, e.g. "tb" → "tb-adults". */
  idPrefix: string;
  guests: ReturnType<typeof useGuests>;
  max?: { adults?: number | null; children?: number | null };
  errors: Record<string, string>;
  /** Under the Children box, e.g. "Age 2 – 11". */
  childHint?: string;
}) {
  return (
    <>
      <Box id={`${idPrefix}-adults`} label="Adults" name="adults" required min={1} max={max.adults} value={guests.adults} onChange={guests.setAdults} error={errors.adults} />
      <Box id={`${idPrefix}-children`} label="Children" name="children" min={0} max={max.children} value={guests.children} onChange={guests.setChildren} error={errors.children} hint={childHint} />
    </>
  );
}

function Box({
  id,
  label,
  name,
  required,
  min,
  max,
  value,
  onChange,
  error,
  hint,
}: {
  id: string;
  label: string;
  name: string;
  required?: boolean;
  min: number;
  max?: number | null;
  value: number;
  onChange: (n: number) => void;
  error?: string;
  hint?: string;
}) {
  const described = [error ? `${id}-err` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <p className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.85rem] font-medium">
        {label}
        {required ? <span className="text-alert"> *</span> : null}
      </label>
      <input
        id={id}
        name={name}
        type="number"
        inputMode="numeric"
        min={min}
        max={max ?? undefined}
        required={required}
        value={Number.isNaN(value) ? "" : value}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
        aria-invalid={!!error || undefined}
        aria-describedby={described}
        className={INPUT}
      />
      {hint ? (
        <span id={`${id}-hint`} className="text-[0.78rem] text-moss">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-err`} className="text-[0.82rem] text-alert">
          {error}
        </span>
      ) : null}
    </p>
  );
}
