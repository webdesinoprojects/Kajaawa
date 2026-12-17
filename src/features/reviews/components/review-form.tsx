"use client";

/**
 * Add or change one review, hide it, or delete it. Checked in the browser with the same
 * zod schema first; the server checks again (the tour still exists) and refuses a save if
 * someone else saved in between (`version`).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { blankReview, reviewSchema, SUBJECT_NOUN, type Review } from "@/content/reviews/schema";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { dangerButton, errorBox, inputClass, labelClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { ApiBody } from "@/server/utils/api-response";
import { CheckIcon } from "@/ui/icons";
import type { AdminReview, ReviewFormOptions } from "../reviews-admin.types";

const API = `${ADMIN_API}/reviews/`;

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "failed"; message: string; conflict?: boolean } | { kind: "saved"; message: string };

type Props = {
  initial: AdminReview | null;
  canEdit: boolean;
  options: ReviewFormOptions;
  today: string;
  /** A new review's tour, experience, cab page or taxi package, already picked (from "Add a review" in its editor). */
  start?: Pick<Review, "subject" | "subjectSlug">;
};

export function ReviewForm(props: Props) {
  return (
    <ConfirmProvider>
      <Form {...props} />
    </ConfirmProvider>
  );
}

const pick = (r: AdminReview): Review => ({
  status: r.status,
  subject: r.subject,
  subjectSlug: r.subjectSlug,
  destinations: r.destinations,
  name: r.name,
  place: r.place,
  date: r.date,
  rating: r.rating,
  text: r.text,
  packageName: r.packageName,
  reply: r.reply,
  replyDate: r.replyDate,
});

function Form({ initial, canEdit, options, today, start }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [value, setValue] = useState<Review>(() => (initial ? pick(initial) : { ...blankReview(today), ...start }));
  const [version, setVersion] = useState(initial?.version ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "busy";
  const disabled = !canEdit || busy;

  const change = (patch: Partial<Review>) => {
    setValue((r) => ({ ...r, ...patch }));
    const keys = Object.keys(patch);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.some((key) => k === key || k.startsWith(`${key}.`)))));
    if (status.kind !== "busy") setStatus({ kind: "idle" });
  };

  async function send(url: string, method: string, body?: unknown): Promise<ApiBody<AdminReview> | null> {
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      const reply = (await res.json()) as ApiBody<AdminReview>;
      if (!reply.ok && reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      return reply;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Nothing was saved. Try again." });
      return null;
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !canEdit) return;
    const local = reviewSchema.safeParse(value);
    if (!local.success) {
      setErrors(issueFields(local.error));
      return setStatus({ kind: "failed", message: "Please fix the highlighted fields." });
    }
    setErrors({});
    setStatus({ kind: "busy" });
    const reply = initial ? await send(`${API}${initial.id}/`, "PUT", { review: local.data, version }) : await send(API, "POST", { review: local.data });
    if (!reply) return;
    if (!reply.ok) {
      if (reply.error.fields) setErrors(reply.error.fields);
      return setStatus({ kind: "failed", message: reply.error.message, conflict: reply.error.code === "CONFLICT" });
    }
    if (!initial) {
      router.replace(`${ADMIN_PATHS.reviews}${reply.data!.id}/`);
      return;
    }
    setValue(pick(reply.data!));
    setVersion(reply.data!.version);
    setStatus({ kind: "saved", message: "Saved." });
    router.refresh();
  }

  async function remove() {
    if (!initial || busy) return;
    const yes = await confirm({
      title: "Delete this review for good?",
      text: `${initial.name}'s review can't be brought back. To take it off the website but keep it, choose “Hidden” and save instead.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!yes) return;
    setStatus({ kind: "busy" });
    const reply = await send(`${API}${initial.id}/`, "DELETE");
    if (!reply) return;
    if (!reply.ok) return setStatus({ kind: "failed", message: reply.error.message });
    router.replace(ADMIN_PATHS.reviews);
    router.refresh();
  }

  const note = (name: string, hint?: string) =>
    errors[name] || hint ? (
      <p id={`rv-${name}-note`} className={`text-[0.82rem] ${errors[name] ? "text-alert" : "text-moss"}`}>
        {errors[name] ?? hint}
      </p>
    ) : null;

  const text = (name: "name" | "place" | "packageName", label: string, hint?: string, placeholder?: string) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`rv-${name}`} className={labelClass}>
        {label}
      </label>
      <input
        id={`rv-${name}`}
        value={value[name]}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => change({ [name]: e.target.value })}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={`rv-${name}-note`}
        className={inputClass(Boolean(errors[name]))}
      />
      {note(name, hint)}
    </div>
  );

  const radio = <T extends string | number>(name: string, current: T, choices: readonly (readonly [T, string, string?])[], onPick: (v: T) => void) => (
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

  const subjectChoices = value.subject === "general" ? [] : { tour: options.tours, experience: options.experiences, cab: options.cabs, taxi: options.taxis }[value.subject];

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-7">
      {!canEdit ? <p className="text-[0.9rem] text-moss">View only. Ask an admin for edit access.</p> : null}

      <fieldset className="flex flex-col gap-3">
        <legend className={`${labelClass} mb-1`}>What is it about?</legend>
        {radio("subject", value.subject, [
          ["tour", "A tour", "Shows on the tour's page and on the pages of the destinations the tour ticks."],
          ["experience", "An experience", "Shows on the experience's page and on the pages of the destinations it ticks."],
          ["cab", "A cab page", "Shows on the cab page (/cars/…) and on the Cabs page of the destinations the cab page ticks."],
          ["taxi", "A taxi package", "Shows on the taxi package's page and on the Cabs page of the destinations the package ticks."],
          ["general", "Kajaawa in general", "Not about one trip. Shows on the pages of the destinations you tick below."],
        ] as const, (subject) => change({ subject, subjectSlug: null, destinations: [] }))}

        {value.subject !== "general" ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rv-subjectSlug" className={labelClass}>
              {SUBJECT_NOUN[value.subject][0].toUpperCase() + SUBJECT_NOUN[value.subject].slice(1)}
            </label>
            <select
              id="rv-subjectSlug"
              value={value.subjectSlug ?? ""}
              disabled={disabled}
              onChange={(e) => change({ subjectSlug: e.target.value || null })}
              aria-invalid={Boolean(errors.subjectSlug)}
              aria-describedby="rv-subjectSlug-note"
              className={inputClass(Boolean(errors.subjectSlug))}
            >
              <option value="">Pick the {SUBJECT_NOUN[value.subject]}…</option>
              {subjectChoices.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            {note("subjectSlug", "A draft can be picked: the review shows once it is published.")}
          </div>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className={`${labelClass} mb-1`}>Show on these destinations</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {options.destinations.map((d) => (
                <label key={d.value} className="flex cursor-pointer items-center gap-2.5 text-[0.95rem] has-[:disabled]:cursor-not-allowed">
                  <input
                    type="checkbox"
                    checked={value.destinations.includes(d.value)}
                    disabled={disabled}
                    onChange={(e) => change({ destinations: e.target.checked ? [...value.destinations, d.value] : value.destinations.filter((s) => s !== d.value) })}
                    className="size-4 accent-river"
                  />
                  {d.label}
                </label>
              ))}
            </div>
            {note("destinations", "Its main page and its Tours, Things to do and Attractions pages. With none ticked, it shows nowhere yet.")}
          </fieldset>
        )}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        {text("name", "Reviewer's name", undefined, "Ananya R.")}
        {text("place", "From (optional)", "Their city or country.", "Bengaluru")}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="rv-date" className={labelClass}>
            Date (optional)
          </label>
          <input id="rv-date" type="date" value={value.date ?? ""} max={today} disabled={disabled} onChange={(e) => change({ date: e.target.value || null })} aria-invalid={Boolean(errors.date)} aria-describedby="rv-date-note" className={inputClass(Boolean(errors.date))} />
          {note("date", "When they wrote it (or took the trip). Newest show first; without a date, after the dated ones.")}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="rv-rating" className={labelClass}>
            Stars
          </label>
          <select id="rv-rating" value={value.rating} disabled={disabled} onChange={(e) => change({ rating: Number(e.target.value) })} aria-describedby="rv-rating-note" className={inputClass(Boolean(errors.rating))}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {"★".repeat(n)} {n}
              </option>
            ))}
          </select>
          {note("rating", "Shown on the review only. The rating on cards stays the one typed on the tour.")}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="rv-text" className={labelClass}>
          Review
        </label>
        <textarea id="rv-text" rows={6} value={value.text} disabled={disabled} onChange={(e) => change({ text: e.target.value })} aria-invalid={Boolean(errors.text)} aria-describedby="rv-text-note" className={inputClass(Boolean(errors.text))} />
        {note("text", `${value.text.length.toLocaleString("en-IN")}/5,000 characters.`)}
      </div>

      {value.subject !== "general" ? text("packageName", "Package they booked (optional)", "Shown under the name, e.g. “Private car”.") : null}

      <div className="flex flex-col gap-3 rounded-xl border border-ink/10 p-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="rv-reply" className={labelClass}>
            Kajaawa&apos;s reply (optional)
          </label>
          <textarea
            id="rv-reply"
            rows={3}
            value={value.reply}
            disabled={disabled}
            onChange={(e) => change({ reply: e.target.value, replyDate: e.target.value && !value.replyDate ? today : value.replyDate })}
            aria-invalid={Boolean(errors.reply)}
            aria-describedby="rv-reply-note"
            className={inputClass(Boolean(errors.reply))}
          />
          {note("reply", "Shown under the review.")}
        </div>
        {value.reply ? (
          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <label htmlFor="rv-replyDate" className={labelClass}>
              Reply date
            </label>
            <input id="rv-replyDate" type="date" value={value.replyDate ?? ""} max={today} disabled={disabled} onChange={(e) => change({ replyDate: e.target.value || null })} aria-invalid={Boolean(errors.replyDate)} aria-describedby="rv-replyDate-note" className={inputClass(Boolean(errors.replyDate))} />
            {note("replyDate")}
          </div>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${labelClass} mb-1`}>On the website</legend>
        {radio("status", value.status, [
          ["published", "Shown", "On every page it belongs to."],
          ["hidden", "Hidden", "Kept here, shown nowhere. Choose Shown to bring it back."],
        ] as const, (s) => change({ status: s }))}
      </fieldset>

      <div role="status" aria-live="polite" className="empty:hidden">
        {status.kind === "failed" ? (
          <div className={errorBox}>
            <p>{status.message}</p>
            {status.conflict ? (
              <button type="button" className="mt-2 font-semibold underline" onClick={() => window.location.reload()}>
                Reload (your unsaved changes will be lost)
              </button>
            ) : null}
          </div>
        ) : null}
        {status.kind === "saved" ? (
          <p className={`${successBox} flex items-center gap-2`}>
            <CheckIcon className="shrink-0" />
            {status.message}
          </p>
        ) : null}
      </div>

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? <span aria-hidden="true" className={spinner} /> : null}
            {initial ? "Save" : "Add review"}
          </button>
          <Link href={ADMIN_PATHS.reviews} className={secondaryButton}>
            {initial ? "Back to the list" : "Cancel"}
          </Link>
          {initial ? (
            <button type="button" onClick={() => void remove()} disabled={busy} className={`${dangerButton} sm:ml-auto`}>
              Delete review
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
