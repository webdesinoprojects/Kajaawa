"use client";

/**
 * The Reviews section inside a tour's editor (client request, 18 Dec 2026), and a cab page's
 * and taxi package's (client request, 29 Dec 2026): its reviews,
 * added, changed, hidden or deleted right here in a popup. They are the same reviews as in
 * Admin → Reviews (same API, same checks), so a change shows on its page and its
 * destinations' pages at once, without saving the editor.
 *
 * Must sit inside a <ConfirmProvider> (the content editor has one). The popup has no
 * <form> of its own: it opens in a portal, and a submit there would still reach the
 * editor's form through React.
 */
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { blankReview, reviewSchema, SUBJECT_NOUN, type Review } from "@/content/reviews/schema";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { errorBox, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { ApiBody } from "@/server/utils/api-response";
import { CheckIcon, EyeIcon, EyeOffIcon, PlusIcon } from "@/ui/icons";
import type { AdminReview } from "../reviews-admin.types";
import { ReviewDetailsFields } from "./review-details-fields";

const API = `${ADMIN_API}/reviews/`;

export type SubjectReviewsInfo = {
  /** Its reviews, shown and hidden; null when the user may not see Admin → Reviews. */
  items: AdminReview[] | null;
  /** The user may add reviews, and change the ones they added (reviews:edit_own). */
  canAdd: boolean;
  /** The user may change every review (reviews:edit). */
  canEditAll: boolean;
  userId: string;
  /** Today in India, the date a new review starts with. */
  today: string;
};

type Props = SubjectReviewsInfo & {
  subject: keyof typeof SUBJECT_NOUN;
  /** null while it is being added (it has no address yet). */
  slug: string | null;
};

type Note = { kind: "ok" | "failed"; text: string } | null;

/** Newest first, undated last, then in the order they were added: as on the page. */
const pageOrder = (a: AdminReview, b: AdminReview) =>
  (a.date === b.date ? 0 : a.date === null ? 1 : b.date === null ? -1 : b.date.localeCompare(a.date)) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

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

const plural = (n: number) => `${n} ${n === 1 ? "review" : "reviews"}`;

const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

async function send(url: string, method: string, body?: unknown): Promise<ApiBody<AdminReview> | null> {
  try {
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
    const reply = (await res.json()) as ApiBody<AdminReview>;
    if (!reply.ok && reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
    return reply;
  } catch {
    return null;
  }
}

const OFFLINE = "Couldn't reach the server. Nothing was saved. Try again.";

export function SubjectReviews({ subject, slug, items: start, canAdd, canEditAll, userId, today }: Props) {
  const confirm = useConfirm();
  const [items, setItems] = useState(start);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  /** The popup: null = closed; `review` null = adding a new one. */
  const [editing, setEditing] = useState<{ review: AdminReview | null } | null>(null);

  const noun = SUBJECT_NOUN[subject];
  /** "the tour's page"; a cab page is a page already. */
  const page = subject === "cab" ? "the cab page" : `the ${noun}'s page`;

  if (slug === null) return <p className="text-[0.95rem] sm:col-span-2">Save the {noun} first; then add its reviews here.</p>;
  if (items === null) return <p className="text-[0.95rem] text-moss sm:col-span-2">Ask an admin for access to Reviews to see or add this {noun}&apos;s reviews.</p>;

  const shown = items.filter((r) => r.status === "published").length;
  const hidden = items.length - shown;

  const put = (saved: AdminReview) => setItems((list) => [...(list ?? []).filter((r) => r.id !== saved.id), saved].sort(pageOrder));

  async function toggle(r: AdminReview) {
    setBusyId(r.id);
    setNote(null);
    const reply = await send(`${API}${r.id}/`, "PUT", { review: { ...pick(r), status: r.status === "published" ? "hidden" : "published" }, version: r.version });
    setBusyId(null);
    if (!reply) return setNote({ kind: "failed", text: OFFLINE });
    if (!reply.ok) return setNote({ kind: "failed", text: reply.error.code === "CONFLICT" ? "Someone else changed this review. Reload the page to see their change." : reply.error.message });
    put(reply.data!);
    setNote({ kind: "ok", text: reply.data!.status === "published" ? `${r.name}'s review is shown again.` : `${r.name}'s review is hidden.` });
  }

  async function remove(r: AdminReview) {
    const yes = await confirm({
      title: "Delete this review for good?",
      text: `${r.name}'s review can't be brought back. To take it off the website but keep it, choose Hide instead.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!yes) return;
    setBusyId(r.id);
    setNote(null);
    const reply = await send(`${API}${r.id}/`, "DELETE");
    setBusyId(null);
    if (!reply) return setNote({ kind: "failed", text: OFFLINE });
    if (!reply.ok) return setNote({ kind: "failed", text: reply.error.message });
    setItems((list) => (list ?? []).filter((x) => x.id !== r.id));
    setNote({ kind: "ok", text: `${r.name}'s review was deleted.` });
  }

  return (
    <div className="flex flex-col gap-4 sm:col-span-2">
      <p className="text-[0.95rem]">
        {items.length === 0
          ? `No reviews yet. Without reviews, ${page} shows no reviews section.`
          : `${plural(shown)} shown on ${page}${hidden ? `, ${hidden} hidden` : ""}. Changes here show on the website at once; no need to save the ${noun}.`}
      </p>

      {items.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {items.map((r) => {
            const busy = busyId === r.id;
            return (
              <li key={r.id} className={`rounded-xl border border-ink/10 p-4 ${r.status === "hidden" ? "bg-fog/60" : "bg-white"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-medium">
                    {r.name}
                    {r.place ? <span className="font-normal text-moss"> · {r.place}</span> : null}
                    {r.date ? <span className="font-normal text-moss"> · {shortDate(r.date)}</span> : null}
                  </p>
                  <p className="flex items-center gap-2 text-[0.9rem]">
                    <span aria-label={`${r.rating} out of 5 stars`} className="tracking-[0.1em] text-mandarin">
                      {"★".repeat(r.rating)}
                      <span className="text-ink/20">{"★".repeat(5 - r.rating)}</span>
                    </span>
                    {r.status === "hidden" ? <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[0.75rem] font-medium">Hidden</span> : null}
                  </p>
                </div>
                {r.packageName ? <p className="mt-0.5 text-[0.85rem] text-moss">{r.packageName}</p> : null}
                <p className="mt-2 line-clamp-3 text-[0.92rem] whitespace-pre-line">{r.text}</p>
                {r.reply ? <p className="mt-2 border-l-2 border-ink/15 pl-3 text-[0.85rem] text-moss line-clamp-2">Reply from Kajaawa: {r.reply}</p> : null}
                {canEditAll || (canAdd && r.createdById === userId) ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => setEditing({ review: r })} className={`${secondaryButton} h-9! px-3! text-[0.85rem]`}>
                      Edit
                    </button>
                    <button type="button" disabled={busy} onClick={() => void toggle(r)} className={`${secondaryButton} h-9! px-3! text-[0.85rem]`}>
                      {busy ? <span aria-hidden="true" className={spinner} /> : r.status === "published" ? <EyeOffIcon /> : <EyeIcon />}
                      {r.status === "published" ? "Hide" : "Show"}
                    </button>
                    <button type="button" disabled={busy} onClick={() => void remove(r)} className={`${secondaryButton} h-9! px-3! text-[0.85rem] text-alert`}>
                      Delete
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      <div role="status" aria-live="polite" className="empty:hidden">
        {note?.kind === "failed" ? <p className={errorBox}>{note.text}</p> : null}
        {note?.kind === "ok" ? (
          <p className={`${successBox} flex items-center gap-2`}>
            <CheckIcon className="shrink-0" />
            {note.text}
          </p>
        ) : null}
      </div>

      {canAdd ? (
        <div>
          <button type="button" onClick={() => setEditing({ review: null })} className={secondaryButton}>
            <PlusIcon /> Add review
          </button>
        </div>
      ) : (
        <p className="text-[0.85rem] text-moss">View only. Ask an admin for edit access to Reviews to add or change them.</p>
      )}

      <Dialog.Root open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[60] bg-river-deep/50 backdrop-blur-[2px] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed top-1/2 left-1/2 z-[61] flex max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-ink/10 bg-white shadow-[0_30px_80px_-30px_rgb(8_44_41/0.55)] outline-none motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]"
          >
            {editing ? (
              <ReviewPopup
                key={editing.review?.id ?? "new"}
                review={editing.review}
                fresh={{ ...blankReview(today), subject, subjectSlug: slug }}
                today={today}
                onSaved={(saved, added) => {
                  put(saved);
                  setEditing(null);
                  setNote({ kind: "ok", text: added ? `${saved.name}'s review was added.` : `${saved.name}'s review was saved.` });
                }}
                onCancel={() => setEditing(null)}
              />
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function ReviewPopup({
  review,
  fresh,
  today,
  onSaved,
  onCancel,
}: {
  review: AdminReview | null;
  fresh: Review;
  today: string;
  onSaved: (saved: AdminReview, added: boolean) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState<Review>(() => (review ? pick(review) : fresh));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<{ text: string; conflict?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (patch: Partial<Review>) => {
    setValue((r) => ({ ...r, ...patch }));
    const keys = Object.keys(patch);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.some((key) => k === key || k.startsWith(`${key}.`)))));
    setFailed(null);
  };

  async function save() {
    if (busy) return;
    const local = reviewSchema.safeParse(value);
    if (!local.success) {
      setErrors(issueFields(local.error));
      return setFailed({ text: "Please fix the highlighted fields." });
    }
    setErrors({});
    setBusy(true);
    const reply = review ? await send(`${API}${review.id}/`, "PUT", { review: local.data, version: review.version }) : await send(API, "POST", { review: local.data });
    setBusy(false);
    if (!reply) return setFailed({ text: OFFLINE });
    if (!reply.ok) {
      if (reply.error.fields) setErrors(reply.error.fields);
      return setFailed({ text: reply.error.message, conflict: reply.error.code === "CONFLICT" });
    }
    onSaved(reply.data!, !review);
  }

  return (
    <>
      <div className="border-b border-ink/10 px-6 pt-5 pb-4">
        <Dialog.Title className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">{review ? `Edit ${review.name}'s review` : "Add review"}</Dialog.Title>
      </div>
      <div className="flex flex-col gap-6 overflow-y-auto px-6 py-5">
        <ReviewDetailsFields value={value} change={change} errors={errors} disabled={busy} today={today} idPrefix="trv" />
      </div>
      <div className="flex flex-col gap-3 border-t border-ink/10 px-6 py-4">
        {failed ? (
          <div role="alert" className={errorBox}>
            <p>{failed.text}</p>
            {failed.conflict ? <p className="mt-1">Someone else changed this review. Close this, reload the page, and try again.</p> : null}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className={secondaryButton}>
            Cancel
          </button>
          <button type="button" onClick={() => void save()} disabled={busy} className={primaryButton}>
            {busy ? <span aria-hidden="true" className={spinner} /> : null}
            {review ? "Save review" : "Add review"}
          </button>
        </div>
      </div>
    </>
  );
}
