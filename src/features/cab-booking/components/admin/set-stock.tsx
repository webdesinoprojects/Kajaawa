"use client";

/**
 * Admin → Cab inventory → Set stock (client decisions, 20 Dec 2026): find a trip by typing and
 * with the filter buttons (One way · Round trip · From airport · To airport · Taxi packages ·
 * Hourly), open it, and set how many of each cab it has. Only the cabs the trip has a price for
 * are listed. Each trip saves on its own, or one cab's count goes on every trip shown at once
 * (bulk edit, 20 Dec 2026: e.g. type "guwahati", Dzire 6, apply).
 */
import { useEffect, useState } from "react";
import { ADMIN_API } from "@/config/admin";
import { card, errorBox, inputClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { ChevronDownIcon } from "@/ui/icons";
import { INVENTORY_KINDS, type InventoryKind, type InventoryTrip } from "../../cab-inventory.types";

type Filter = "all" | InventoryKind;

/** Every typed word starts a word of the trip's name or detail ("guw shi" → Guwahati → Shillong). Shared with All stock. */
export function matches(trip: Pick<InventoryTrip, "title" | "detail">, typed: string): boolean {
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const own = `${trip.title} ${trip.detail}`.toLowerCase().split(/[\s→·\-/()]+/).filter(Boolean);
  return words.every((w) => own.some((o) => o.startsWith(w)));
}

/** `initialOpen`: a trip to open and scroll to (from All stock's "Change numbers"). */
export function SetStock({ initial, canEdit, initialOpen }: { initial: InventoryTrip[]; canEdit: boolean; initialOpen?: string }) {
  const [trips, setTrips] = useState(initial);
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(() => (initialOpen && initial.some((t) => t.pool === initialOpen) ? initialOpen : null));
  useEffect(() => {
    if (initialOpen) document.getElementById(`trip-${initialOpen}`)?.scrollIntoView({ block: "center" });
  }, [initialOpen]);
  const shown = trips.filter((t) => (filter === "all" || t.kind === filter) && matches(t, typed));
  const countOf = (f: Filter) => trips.filter((t) => f === "all" || t.kind === f).length;

  if (!trips.length) {
    return <p className="text-moss">No trips have prices yet. Add routes, airport transfers, taxi packages or hourly fares in Cab fares first.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <label className="sr-only" htmlFor="stock-search">
          Find a trip
        </label>
        <input
          id="stock-search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Find a trip, e.g. “guw che” for Guwahati → Cherrapunji"
          autoComplete="off"
          className={`${inputClass()} h-11 max-w-xl px-4`}
        />
        <div role="group" aria-label="Show trips of one kind" className="flex flex-wrap gap-2">
          {([{ id: "all", label: "All" }, ...INVENTORY_KINDS] as { id: Filter; label: string }[]).map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={filter === k.id}
              onClick={() => setFilter(k.id)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[0.88rem] transition-colors ${filter === k.id ? "border-river bg-river text-cloud" : "border-ink/15 bg-white text-ink hover:border-ink/35"}`}
            >
              {k.label} <span className={filter === k.id ? "text-cloud/70" : "text-moss"}>{countOf(k.id)}</span>
            </button>
          ))}
        </div>
      </div>

      {canEdit && shown.length ? (
        <BulkEdit
          key={`${filter}|${typed}`}
          shown={shown}
          onSaved={(saved) => {
            const byPool = new Map(saved.map((t) => [t.pool, t]));
            setTrips((list) => list.map((x) => byPool.get(x.pool) ?? x));
            setOpen(null); // an open card would still show the old numbers
          }}
        />
      ) : null}

      <p className="text-[0.85rem] text-moss" aria-live="polite">
        {shown.length === trips.length ? `${trips.length} trips` : `${shown.length} of ${trips.length} trips`}
        {canEdit ? " · click one to change its numbers" : " · view only"}
      </p>

      {shown.length ? (
        <ul className={`${card} divide-y divide-ink/10 overflow-hidden`}>
          {shown.map((t) => {
            const isOpen = open === t.pool;
            return (
              <li key={t.pool} id={`trip-${t.pool}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : t.pool)}
                  className="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-fog/60 sm:px-5"
                >
                  <span className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                    <span className="font-medium">
                      {t.title}
                      {t.draft ? <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] font-normal text-moss">Draft</span> : null}
                    </span>
                    <span className="text-[0.82rem] text-moss">{t.detail}</span>
                  </span>
                  <span className="flex min-w-0 flex-wrap gap-1.5">
                    {t.cabs.map((c) => (
                      <span key={c.key} className={`rounded-full px-2.5 py-0.5 text-[0.78rem] tabular-nums ${c.count ? "bg-fog text-ink" : "bg-alert/[0.07] text-alert"}`}>
                        {c.name.replace(/\s*\/\s*Similar$/i, "")} {c.count}
                      </span>
                    ))}
                  </span>
                  <ChevronDownIcon className={`shrink-0 text-moss transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen ? (
                  <StockCard
                    key={t.pool}
                    trip={t}
                    canEdit={canEdit}
                    onSaved={(saved) => setTrips((list) => list.map((x) => (x.pool === saved.pool ? saved : x)))}
                    onClose={() => setOpen(null)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-moss">No trip matches “{typed.trim()}”{filter === "all" ? "" : " with this filter"}.</p>
      )}
    </div>
  );
}

/** One trip's numbers: a box per cab, Save. */
function StockCard({ trip, canEdit, onSaved, onClose }: { trip: InventoryTrip; canEdit: boolean; onSaved: (t: InventoryTrip) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(trip.cabs.map((c) => [c.key, String(c.count)])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const bad = trip.cabs.filter((c) => !/^\d{1,3}$/.test(draft[c.key]?.trim() ?? ""));
  const changed = trip.cabs.some((c) => Number(draft[c.key]) !== c.count);

  async function save() {
    if (bad.length || !changed || busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`${ADMIN_API}/cab-inventory/`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pool: trip.pool,
          counts: Object.fromEntries(trip.cabs.map((c) => [c.key, Number(draft[c.key])])),
          before: Object.fromEntries(trip.cabs.map((c) => [c.key, c.count])),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; data?: InventoryTrip; error?: { message?: string } } | null;
      if (!res.ok || !json?.data) throw new Error(json?.error?.message ?? "Could not save. Please try again.");
      onSaved(json.data);
      setDraft(Object.fromEntries(json.data.cabs.map((c) => [c.key, String(c.count)])));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error && e.name !== "TimeoutError" ? e.message : "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-ink/10 bg-fog/40 px-4 py-4 sm:px-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-4"
      >
        <fieldset className="flex flex-col gap-2" disabled={!canEdit || busy}>
          <legend className="mb-2 text-[0.9rem] font-medium">
            Cabs for {trip.title} · {trip.detail}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {trip.cabs.map((c) => {
              const invalid = bad.includes(c);
              return (
                <label key={c.key} className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
                  <span className="text-[0.92rem]">
                    {c.name}
                    {c.hidden ? <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] text-moss">Hidden</span> : null}
                  </span>
                  <input
                    inputMode="numeric"
                    aria-label={`${c.name}: cabs`}
                    aria-invalid={invalid}
                    value={draft[c.key] ?? ""}
                    onChange={(e) => {
                      setSaved(false);
                      setDraft((d) => ({ ...d, [c.key]: e.target.value.replace(/[^\d]/g, "").slice(0, 3) }));
                    }}
                    className={`${inputClass(invalid)} h-10! w-20! px-3! text-right tabular-nums`}
                  />
                </label>
              );
            })}
          </div>
          <p className="text-[0.82rem] text-moss">0 shows that cab as Sold out on this trip. These numbers are this trip&apos;s own: other trips keep theirs.</p>
        </fieldset>
        {bad.length ? <p className="text-[0.85rem] text-alert">Enter a whole number from 0 to 999 for {bad.map((c) => c.name).join(", ")}.</p> : null}
        {error ? <p role="alert" className={errorBox}>{error}</p> : null}
        {saved ? <p role="status" className={successBox}>Saved. The website uses the new numbers at once.</p> : null}
        <div className="flex flex-wrap gap-2">
          {canEdit ? (
            <button type="submit" disabled={busy || !changed || bad.length > 0} className={primaryButton}>
              {busy ? <span className={spinner} /> : null}
              Save
            </button>
          ) : null}
          <button type="button" onClick={onClose} className={secondaryButton}>
            Close
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * One cab's count on every trip shown (the search and filter decide which). Trips without a price
 * for that cab are skipped. Asks once before saving, saying how many trips change.
 */
function BulkEdit({ shown, onSaved }: { shown: InventoryTrip[]; onSaved: (saved: InventoryTrip[]) => void }) {
  const cabs = [...new Map(shown.flatMap((t) => t.cabs).map((c) => [c.key, c.name])).entries()];
  const [vehicle, setVehicle] = useState(cabs[0]?.[0] ?? "");
  const [value, setValue] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const name = cabs.find(([k]) => k === vehicle)?.[1] ?? "";
  const offering = shown.filter((t) => t.cabs.some((c) => c.key === vehicle));
  const skipped = shown.length - offering.length;
  const valid = /^\d{1,3}$/.test(value);

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${ADMIN_API}/cab-inventory/bulk/`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pools: shown.map((t) => t.pool),
          vehicle,
          count: Number(value),
          before: Object.fromEntries(offering.map((t) => [t.pool, t.cabs.find((c) => c.key === vehicle)!.count])),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json().catch(() => null)) as { data?: InventoryTrip[]; error?: { message?: string } } | null;
      if (!res.ok || !json?.data) throw new Error(json?.error?.message ?? "Could not save. Please try again.");
      onSaved(json.data);
      setDone(`Saved: ${name} is now ${Number(value)} on ${json.data.length} trip${json.data.length === 1 ? "" : "s"}.`);
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error && e.name !== "TimeoutError" ? e.message : "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!cabs.length) return null;
  return (
    <div className={`${card} flex flex-col gap-3 p-4 sm:p-5`}>
      <div>
        <p className="font-medium">Change all shown at once</p>
        <p className="text-[0.85rem] text-moss">Sets one cab&apos;s number on every trip in the list below. Narrow the list first with the search and the buttons above.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[0.85rem] text-moss">Cab</span>
          <select
            value={vehicle}
            onChange={(e) => {
              setVehicle(e.target.value);
              setConfirming(false);
              setDone(null);
            }}
            disabled={busy}
            className={`${inputClass()} h-10! appearance-auto px-3!`}
          >
            {cabs.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[0.85rem] text-moss">Cabs</span>
          <input
            inputMode="numeric"
            value={value}
            onChange={(e) => {
              setValue(e.target.value.replace(/[^\d]/g, "").slice(0, 3));
              setConfirming(false);
              setDone(null);
            }}
            disabled={busy}
            placeholder="e.g. 6"
            className={`${inputClass()} h-10! w-24! px-3! text-right tabular-nums`}
          />
        </label>
        {!confirming ? (
          <button type="button" disabled={!valid || !offering.length} onClick={() => setConfirming(true)} className={secondaryButton}>
            Apply to {offering.length} trip{offering.length === 1 ? "" : "s"}
          </button>
        ) : null}
      </div>
      {confirming ? (
        <div className="flex flex-col gap-2 rounded-xl border border-ink/10 bg-fog/50 p-3">
          <p className="text-[0.92rem]">
            Set {name} to <strong>{Number(value)}</strong> on {offering.length} trip{offering.length === 1 ? "" : "s"}?
            {skipped ? ` ${skipped} shown trip${skipped === 1 ? " has" : "s have"} no ${name} price and ${skipped === 1 ? "is" : "are"} left as ${skipped === 1 ? "it is" : "they are"}.` : ""}
            {Number(value) === 0 ? ` 0 shows ${name} as Sold out on them.` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void apply()} disabled={busy} className={primaryButton}>
              {busy ? <span className={spinner} /> : null}
              Yes, apply
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={secondaryButton}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {error ? <p role="alert" className={errorBox}>{error}</p> : null}
      {done ? <p role="status" className={successBox}>{done}</p> : null}
    </div>
  );
}
