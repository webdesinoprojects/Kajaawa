"use client";

/**
 * The Travellers (adults; the client's word, 28 Dec 2026) and Children boxes of the taxi package form.
 * A box can be emptied while typing: `guestCount` reads that as 0, so the price and the
 * Pay button never break (an empty Travellers box is caught when Pay is pressed).
 */
import { NO_SPIN } from "@/ui/no-spin";
import { useState } from "react";

const BOX =
  "flex items-center justify-between gap-2 rounded-lg border bg-cloud px-3 py-2 transition-colors focus-within:border-ink";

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
  if (!Number.isInteger(adults) || adults < 1) errors.adults = "At least 1 traveller.";
  else if (max.adults != null && adults > max.adults) errors.adults = `Up to ${max.adults} travellers online. For a bigger group, please call us.`;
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
      <Box id={`${idPrefix}-adults`} label="Travellers" name="adults" required min={1} max={max.adults} value={guests.adults} onChange={guests.setAdults} error={errors.adults} />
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
  return (
    <NumberFieldBox
      id={id}
      label={label}
      name={name}
      required={required}
      min={min}
      max={max ?? undefined}
      value={Number.isNaN(value) ? "" : value}
      onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
      error={error}
      hint={hint}
    />
  );
}

/**
 * Number input with the label placed inside the left of the box so prefilled counts
 * (e.g. 2 adults, 0 children) stay labelled without text above the field.
 */
export function NumberFieldBox({
  id,
  label,
  required,
  error,
  hint,
  ...rest
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const described = [error ? `${id}-err` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  const inside = `${label}${required ? " *" : ""}`;
  return (
    <p className="flex min-w-0 flex-col gap-1">
      <span className={`${BOX} ${error ? "border-alert" : "border-ink/15"}`}>
        <label htmlFor={id} className="min-w-0 cursor-text truncate text-[1rem] whitespace-nowrap text-moss/50 select-none md:text-[0.92rem]">
          {inside}
        </label>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          required={required}
          placeholder={inside}
          aria-invalid={!!error || undefined}
          aria-describedby={described}
          className={`${NO_SPIN} w-8 min-w-0 shrink-0 bg-transparent text-right text-[1rem] text-ink placeholder:text-transparent focus:outline-none md:text-[0.92rem]`}
          // The number sits at the right: a click would put the cursor in front of it, so select it instead.
          onFocus={(e) => e.currentTarget.select()}
          onMouseUp={(e) => e.preventDefault()}
          {...rest}
        />
      </span>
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
