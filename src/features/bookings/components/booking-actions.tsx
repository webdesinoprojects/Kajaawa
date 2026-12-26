"use client";

/**
 * What the office can do on a booking's page (BOOKING_AND_PAYMENT.md 7e, phase 3): mark
 * completed, cancel, the team note, mark a payment problem handled, send a failed email
 * again. Each sends PATCH to the booking's admin API, which checks everything again
 * (status, permission, someone else's change) and records it in History.
 */
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { dangerButton, errorBox, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";

type State = { kind: "idle" } | { kind: "busy" } | { kind: "done"; message: string } | { kind: "failed"; message: string };

/** Sends one action; refreshes the page on success. */
function useAction(ref: string) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });
  const run = async (body: Record<string, string>, done: string) => {
    if (state.kind === "busy") return false;
    setState({ kind: "busy" });
    try {
      const res = await fetch(`${ADMIN_API}/bookings/${ref}/`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      const reply = (await res.json()) as ApiBody<unknown>;
      if (!reply.ok) {
        if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
        setState({ kind: "failed", message: Object.values(reply.error.fields ?? {})[0] ?? reply.error.message });
        return false;
      }
      setState({ kind: "done", message: done });
      router.refresh();
      return true;
    } catch {
      setState({ kind: "failed", message: "Couldn't reach the server. Nothing was changed. Try again." });
      return false;
    }
  };
  return { state, run, busy: state.kind === "busy" };
}

function Feedback({ state }: { state: State }) {
  if (state.kind === "failed") return <p role="alert" className={errorBox}>{state.message}</p>;
  if (state.kind === "done") return <p role="status" className={successBox}>{state.message}</p>;
  return null;
}

const Spin = () => <span aria-hidden="true" className={spinner} />;

/** Mark completed / Cancel, for the statuses where the office may change it. */
export function StatusActions({ refId, version, status, waiting }: { refId: string; version: string; status: string; waiting: boolean }) {
  const uid = useId();
  const { state, run, busy } = useAction(refId);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const canComplete = status === "confirmed";
  const canCancel = status === "confirmed" || waiting;
  if (!canComplete && !canCancel) return <p className="text-[0.88rem] text-moss">Nothing to change: this booking is {status === "pending_payment" ? "expired" : status}.</p>;

  return (
    <div className="flex flex-col gap-4">
      {cancelling ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run({ action: "cancel", version, reason }, "Booking cancelled. The cab is free again.")) setCancelling(false);
          }}
          className="flex flex-col gap-3"
        >
          <p className="text-[0.88rem] leading-relaxed">
            {status === "confirmed"
              ? "The cab is freed at once. The customer is not emailed and nothing is refunded automatically yet: call them, and refund in the Cashfree dashboard if needed."
              : "The cab is freed at once. If the customer still pays, the payment is flagged here for a refund."}
          </p>
          <label htmlFor={`${uid}-reason`} className="text-[0.85rem] font-medium">
            Why? <span className="text-moss">(goes into History)</span>
          </label>
          <textarea id={`${uid}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} className="rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-[0.95rem] outline-none focus:border-river" placeholder="Customer called: plans changed" />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || reason.trim().length < 3} className={dangerButton}>
              {busy ? <Spin /> : null}
              Cancel booking
            </button>
            <button type="button" onClick={() => setCancelling(false)} disabled={busy} className={secondaryButton}>
              Keep it
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canComplete ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Mark this trip as completed? This can't be undone.")) void run({ action: "complete", version }, "Marked completed.");
              }}
              className={primaryButton}
            >
              {busy ? <Spin /> : null}
              Mark completed
            </button>
          ) : null}
          {canCancel ? (
            <button type="button" disabled={busy} onClick={() => setCancelling(true)} className={dangerButton}>
              Cancel booking…
            </button>
          ) : null}
        </div>
      )}
      <Feedback state={state} />
    </div>
  );
}

/** The customer asked to cancel (26 Dec 2026): keep the booking. Cancelling is "Cancel booking…" in Status. */
export function KeepBooking({ refId, version }: { refId: string; version: string }) {
  const { state, run, busy } = useAction(refId);
  return (
    <div className="flex flex-col items-start gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (window.confirm("Keep this booking? The request is closed. Tell the customer yourself: they are not emailed.")) void run({ action: "keep", version }, "Booking kept.");
        }}
        className={secondaryButton}
      >
        {busy ? <Spin /> : null}
        Keep the booking
      </button>
      <Feedback state={state} />
    </div>
  );
}

/** The private team note. */
export function TeamNote({ refId, version, note }: { refId: string; version: string; note: string }) {
  const uid = useId();
  const { state, run, busy } = useAction(refId);
  const [value, setValue] = useState(note);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run({ action: "note", version, adminNote: value }, "Note saved.");
      }}
      className="flex flex-col gap-3"
    >
      <label htmlFor={`${uid}-note`} className="sr-only">
        Team note
      </label>
      <textarea id={`${uid}-note`} value={value} onChange={(e) => setValue(e.target.value)} rows={4} maxLength={2000} className="rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-[0.95rem] outline-none focus:border-river" placeholder="Only the team sees this." />
      <div>
        <button type="submit" disabled={busy || value.trim() === note.trim()} className={secondaryButton}>
          {busy ? <Spin /> : null}
          Save note
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

/** "Mark as handled" on a payment problem, with what was done. */
export function HandleProblem({ refId, cfPaymentId }: { refId: string; cfPaymentId: string }) {
  const uid = useId();
  const { state, run, busy } = useAction(refId);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (!open) {
    return (
      <div className="mt-2 flex flex-col gap-2">
        <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} h-9 self-start px-3.5 text-[0.85rem]`}>
          Mark as handled…
        </button>
        <Feedback state={state} />
      </div>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run({ action: "handle-payment", cfPaymentId, note }, "Marked as handled.")) setOpen(false);
      }}
      className="mt-2 flex flex-col gap-2"
    >
      <label htmlFor={`${uid}-h`} className="text-[0.85rem] font-medium">
        What was done?
      </label>
      <input id={`${uid}-h`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="h-10 rounded-xl border border-ink/15 bg-white px-3.5 text-[0.92rem] outline-none focus:border-river" placeholder="Refunded ₹625 in Cashfree on 9 Dec" />
      <div className="flex gap-2">
        <button type="submit" disabled={busy || note.trim().length < 3} className={`${primaryButton} h-9 px-3.5 text-[0.85rem]`}>
          {busy ? <Spin /> : null}
          Mark as handled
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={busy} className={`${secondaryButton} h-9 px-3.5 text-[0.85rem]`}>
          Cancel
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

/** "Send again" on an email that failed all its tries. */
export function ResendEmail({ refId, type }: { refId: string; type: string }) {
  const { state, run, busy } = useAction(refId);
  return (
    <div className="mt-1.5 flex flex-col gap-2">
      <button type="button" disabled={busy} onClick={() => void run({ action: "resend-email", type }, "Sending again. This list updates once it's sent.")} className={`${secondaryButton} h-9 self-start px-3.5 text-[0.85rem]`}>
        {busy ? <Spin /> : null}
        Send again
      </button>
      <Feedback state={state} />
    </div>
  );
}
