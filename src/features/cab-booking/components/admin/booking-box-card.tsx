"use client";

/**
 * On a cab page's edit screen: how the booking box at the top of that page opens.
 * Saved on its own button, apart from the article.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { card, errorBox, inputClass, labelClass, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";

type Box = { tab: "outstation" | "sightseeing" | "airport" | "hourly"; dir?: "from" | "to"; from?: string; to?: string; city?: string };

const TABS = [
  ["", "Normal (Outstation, nothing filled in)"],
  ["outstation", "Outstation"],
  ["sightseeing", "Sightseeing"],
  ["airport", "Airport"],
  ["hourly", "Hourly"],
] as const;

export function BookingBoxCard({ pageId, initial, version, route, canEdit }: { pageId: string; initial: Box | null; version: string; route: string | null; canEdit: boolean }) {
  const router = useRouter();
  const [box, setBox] = useState<Box | null>(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string; conflict?: boolean } | null>(null);

  const change = (next: Box | null) => {
    setBox(next);
    setMessage(null);
  };

  async function save() {
    setBusy(true);
    setMessage(null);
    // Empty boxes are left out.
    const clean = box && (Object.fromEntries(Object.entries(box).filter(([, v]) => v)) as Box);
    try {
      const res = await fetch(`${ADMIN_API}/cab-pages/${pageId}/booking-box/`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookingBox: clean, version }),
        signal: AbortSignal.timeout(30_000),
      });
      const reply = (await res.json()) as ApiBody;
      if (!reply.ok && reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      if (reply.ok) {
        setMessage({ ok: true, text: "Saved. The page shows the change now." });
        router.refresh();
      } else {
        const firstField = reply.error.fields ? Object.values(reply.error.fields)[0] : undefined;
        setMessage({ ok: false, text: firstField ?? reply.error.message, conflict: reply.error.code === "CONFLICT" });
      }
    } catch {
      setMessage({ ok: false, text: "Couldn't reach the server. Nothing was saved. Try again." });
    }
    setBusy(false);
  }

  const input = (name: "from" | "to" | "city", label: string) => (
    <label className="flex flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <input value={box?.[name] ?? ""} disabled={!canEdit || busy} maxLength={100} onChange={(e) => change({ ...box!, [name]: e.target.value })} className={inputClass()} />
    </label>
  );

  return (
    <section aria-labelledby="box-title" className={`${card} p-5 sm:p-7`}>
      <h2 id="box-title" className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
        Cabs search form (pre-fill)
      </h2>
      {route ? (
        <p className="mt-2 text-moss">
          This page belongs to the route <strong className="text-ink">{route}</strong>, so its Cabs search form opens on that route. Change this in Cab fares → Routes.
        </p>
      ) : (
        <>
          <p className="mt-1 text-[0.9rem] text-moss">What the Cabs search form at the top of this page has chosen and filled in when a visitor arrives.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Opens on</span>
              <select
                value={box?.tab ?? ""}
                disabled={!canEdit || busy}
                onChange={(e) => change(e.target.value ? { tab: e.target.value as Box["tab"], ...(e.target.value === "airport" ? { dir: "from" } : {}) } : null)}
                className={`${inputClass()} appearance-auto`}
              >
                {TABS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {box?.tab === "airport" ? (
              <label className="flex flex-col gap-1.5">
                <span className={labelClass}>Direction</span>
                <select value={box.dir ?? "from"} disabled={!canEdit || busy} onChange={(e) => change({ ...box, dir: e.target.value as "from" | "to" })} className={`${inputClass()} appearance-auto`}>
                  <option value="from">Pickup from the airport</option>
                  <option value="to">Drop to the airport</option>
                </select>
              </label>
            ) : null}
            {box?.tab === "outstation" || box?.tab === "airport" ? (
              <>
                {input("from", "Pickup filled in")}
                {input("to", "Drop filled in")}
              </>
            ) : null}
            {box?.tab === "hourly" ? input("city", "City filled in") : null}
          </div>
          <div className="mt-5 flex flex-col items-start gap-3">
            <div role="status" aria-live="polite" className="empty:hidden">
              {message ? (
                <div className={message.ok ? successBox : errorBox}>
                  <p>{message.text}</p>
                  {message.conflict ? (
                    <button type="button" className="mt-2 font-semibold underline" onClick={() => window.location.reload()}>
                      Reload (your unsaved changes will be lost)
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            {canEdit ? (
              <button type="button" onClick={() => void save()} disabled={busy} className={secondaryButton}>
                {busy ? <span aria-hidden="true" className={spinner} /> : null}
                Save search form
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
