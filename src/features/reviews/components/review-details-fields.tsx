"use client";

/**
 * The fields of one review (who wrote it, stars, words, reply, shown or hidden), shared by
 * Admin → Reviews and the Reviews section inside the tour, cab page and taxi package editors. What it is
 * about is picked by the caller.
 */
import type { Review } from "@/content/reviews/schema";
import { textareaClass } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";

type Props = {
  value: Review;
  change: (patch: Partial<Review>) => void;
  errors: Record<string, string>;
  disabled: boolean;
  today: string;
  /** Prefix for the fields' ids, so two forms on one screen don't clash. */
  idPrefix?: string;
};

export function ReviewDetailsFields({ value, change, errors, disabled, today, idPrefix = "rv" }: Props) {
  const id = (name: string) => `${idPrefix}-${name}`;

  const note = (name: string, hint?: string) =>
    errors[name] || hint ? (
      <p id={`${id(name)}-note`} className={`text-[0.82rem] ${errors[name] ? "text-alert" : "text-moss"}`}>
        {errors[name] ?? hint}
      </p>
    ) : null;

  const text = (name: "name" | "place" | "packageName", label: string, hint?: string, placeholder?: string) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id(name)} className={labelClass}>
        {label}
      </label>
      <input
        id={id(name)}
        value={value[name]}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => change({ [name]: e.target.value })}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={`${id(name)}-note`}
        className={inputClass(Boolean(errors[name]))}
      />
      {note(name, hint)}
    </div>
  );

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        {text("name", "Reviewer's name", undefined, "Ananya R.")}
        {text("place", "From (optional)", "Their city or country.", "Bengaluru")}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("date")} className={labelClass}>
            Date (optional)
          </label>
          <input id={id("date")} type="date" value={value.date ?? ""} max={today} disabled={disabled} onChange={(e) => change({ date: e.target.value || null })} aria-invalid={Boolean(errors.date)} aria-describedby={`${id("date")}-note`} className={inputClass(Boolean(errors.date))} />
          {note("date", "When they wrote it (or took the trip). Newest show first; without a date, after the dated ones.")}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("rating")} className={labelClass}>
            Stars
          </label>
          <select id={id("rating")} value={value.rating} disabled={disabled} onChange={(e) => change({ rating: Number(e.target.value) })} aria-describedby={errors.rating || (value.subject !== "cab" && value.subject !== "taxi") ? `${id("rating")}-note` : undefined} className={inputClass(Boolean(errors.rating))}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {"★".repeat(n)} {n}
              </option>
            ))}
          </select>
          {note("rating", value.subject === "cab" || value.subject === "taxi" ? undefined : "A tour's star rating is the average of its shown reviews.")}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("text")} className={labelClass}>
          Review
        </label>
        <textarea id={id("text")} rows={6} value={value.text} disabled={disabled} onChange={(e) => change({ text: e.target.value })} aria-invalid={Boolean(errors.text)} aria-describedby={`${id("text")}-note`} className={textareaClass(Boolean(errors.text))} />
        {note("text", `${value.text.length.toLocaleString("en-IN")}/5,000 characters.`)}
      </div>

      {value.subject !== "general" ? text("packageName", "Package they booked (optional)", "Shown under the name, e.g. “Private car”.") : null}

      <div className="flex flex-col gap-3 rounded-xl border border-ink/10 p-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("reply")} className={labelClass}>
            Kajaawa&apos;s reply (optional)
          </label>
          <textarea
            id={id("reply")}
            rows={3}
            value={value.reply}
            disabled={disabled}
            onChange={(e) => change({ reply: e.target.value, replyDate: e.target.value && !value.replyDate ? today : value.replyDate })}
            aria-invalid={Boolean(errors.reply)}
            aria-describedby={`${id("reply")}-note`}
            className={textareaClass(Boolean(errors.reply))}
          />
          {note("reply", "Shown under the review.")}
        </div>
        {value.reply ? (
          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <label htmlFor={id("replyDate")} className={labelClass}>
              Reply date
            </label>
            <input id={id("replyDate")} type="date" value={value.replyDate ?? ""} max={today} disabled={disabled} onChange={(e) => change({ replyDate: e.target.value || null })} aria-invalid={Boolean(errors.replyDate)} aria-describedby={`${id("replyDate")}-note`} className={inputClass(Boolean(errors.replyDate))} />
            {note("replyDate")}
          </div>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${labelClass} mb-1`}>On the website</legend>
        <RadioChoices
          name={id("status")}
          current={value.status}
          disabled={disabled}
          choices={[
            ["published", "Shown", "On every page it belongs to."],
            ["hidden", "Hidden", "Kept here, shown nowhere. Choose Shown to bring it back."],
          ]}
          onPick={(s) => change({ status: s })}
        />
      </fieldset>
    </>
  );
}

/** A column of radio cards (label + optional help line). */
export function RadioChoices<T extends string | number>({
  name,
  current,
  choices,
  disabled,
  onPick,
}: {
  name: string;
  current: T;
  choices: readonly (readonly [T, string, string?])[];
  disabled: boolean;
  onPick: (v: T) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {choices.map(([v, label, help]) => (
        <label key={String(v)} className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-fog/40 p-3 has-[:checked]:border-river/40 has-[:checked]:bg-river/5 has-[:disabled]:cursor-not-allowed">
          <input type="radio" name={name} checked={current === v} disabled={disabled} onChange={() => onPick(v)} className="mt-1 size-4 accent-river" />
          <span>
            <span className="block font-medium">{label}</span>
            {help ? <span className="block text-[0.85rem] text-moss">{help}</span> : null}
          </span>
        </label>
      ))}
    </div>
  );
}
