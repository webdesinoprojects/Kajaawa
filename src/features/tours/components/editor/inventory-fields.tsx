"use client";

/**
 * The tour editor's Inventory tab (client request, 30 Dec 2026): adult and child places of each
 * package. "Fill dates" sets them for a range, like Cab inventory; "Dates" shows two weeks, and a
 * day clicked can be changed. Both save at once, on their own, apart from the tour's own Save.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { EditorSectionCard } from "@/features/admin-shell/components/content-editor";
import { errorBox, inputClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { messageOf, put } from "@/features/cab-booking/components/admin/city-stock-api";
import { shiftIsoDate } from "@/ui/business-date";
import { FEW_PLACES, MAX_PLACES, type FillReply, type Places, type PlacesDay, type TourPlacesView } from "../../inventory";

const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const shortDay = (iso: string) => format(iso, { day: "numeric", month: "short" });
const longDay = (iso: string) => format(iso, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const okNumber = (s: string) => /^\d{1,3}$/.test(s.trim()) && Number(s) <= MAX_PLACES;
const persons = (p: Places) => `${p.adults} ${p.adults === 1 ? "adult" : "adults"}, ${p.children} ${p.children === 1 ? "child" : "children"}`;
const untilText = (until: string | null, today: string) => (!until ? "No dates filled: no limit" : until < today ? `Ended ${longDay(until)}: can't be booked online` : `Filled until ${longDay(until)}`);
const freeOf = (d: PlacesDay): Places | null => d.total && { adults: d.total.adults - d.offline.adults - d.booked.adults, children: d.total.children - d.offline.children - d.booked.children };

type Pkg = TourPlacesView["packages"][number];
type Common = { view: TourPlacesView; url: string; canEdit: boolean; onSaved: () => void };

/** `tourId` null: the tour is being added. `version` changes with each save of the tour, which may change its packages. */
function useTourPlaces(tourId: string | null, version: string) {
  const [view, setView] = useState<TourPlacesView | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  const url = `${ADMIN_API}/tours/${tourId}/stock/`;
  useEffect(() => {
    if (!tourId) return;
    const stop = new AbortController();
    fetch(`${url}${from ? `?from=${from}` : ""}`, { signal: stop.signal })
      .then((r) => r.json())
      .then((reply: { ok: boolean; data?: TourPlacesView }) => {
        if (!reply.ok || !reply.data) throw new Error("refused");
        setView(reply.data);
        setFailed(false);
      })
      .catch(() => {
        if (!stop.signal.aborted) setFailed(true);
      });
    return () => stop.abort();
  }, [tourId, url, from, version, asked]);
  return { tourId, view, failed, url, setFrom, reload: () => setAsked((n) => n + 1) };
}
type TourPlacesState = ReturnType<typeof useTourPlaces>;

/** Both parts of the tab. `queriesOnly`: the tour's "Book online" is off, so nothing is limited yet. */
export function InventoryTab({ tourId, version, canEdit, queriesOnly }: { tourId: string | null; version: string; canEdit: boolean; queriesOnly: boolean }) {
  const state = useTourPlaces(tourId, version);
  return (
    <>
      <EditorSectionCard
        id="stock-fill"
        title="Fill dates"
        text={`Choose the dates, then how many adults and children can start each package on every one of them. A trip of several days counts on its start date only. Packages don't share places.${queriesOnly ? " This tour takes queries only (Settings → Type & payment), so the limit starts working once “Book online” is on." : ""}`}
      >
        <InventoryFill state={state} canEdit={canEdit} />
      </EditorSectionCard>
      <EditorSectionCard id="stock-dates" title="Dates" text="What is free on each date. Bookings by phone or WhatsApp aren't known to the website: add them here so they count.">
        <InventoryDates state={state} canEdit={canEdit} />
      </EditorSectionCard>
    </>
  );
}

/** What both parts show until the numbers are there. */
function Waiting({ state }: { state: TourPlacesState }) {
  if (!state.tourId) return <p className="text-[0.95rem] sm:col-span-2">Add the tour first; then its packages show here.</p>;
  if (state.failed)
    return (
      <div className={`${errorBox} flex flex-wrap items-center justify-between gap-3 sm:col-span-2`}>
        <span>The places couldn&apos;t be loaded.</span>
        <button type="button" onClick={state.reload} className={secondaryButton}>
          Try again
        </button>
      </div>
    );
  if (!state.view) return <p className="text-moss sm:col-span-2">Loading the places…</p>;
  return <p className="text-[0.95rem] sm:col-span-2">Add a package and save the tour; then it shows here.</p>;
}

const ready = (s: TourPlacesState): s is TourPlacesState & { view: TourPlacesView } => Boolean(s.tourId && !s.failed && s.view?.packages.length);

function NumberBox({ label, name, value, bad, onChange }: { label: string; /** For screen readers: which package. */ name?: string; value: string; bad: boolean; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-[0.85rem]">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_PLACES}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={name ? `${name}: ${label}` : undefined}
        aria-invalid={bad || undefined}
        className={`${inputClass(bad)} h-11! w-24! px-3! text-right`}
      />
    </label>
  );
}

// ─── 1. Fill dates ───────────────────────────────────────────────────────────

const RANGES = [
  { label: "1 month", days: 30 },
  { label: "6 months", days: 182 },
  { label: "1 year", days: 365 },
] as const;

function InventoryFill({ state, canEdit }: { state: TourPlacesState; canEdit: boolean }) {
  return ready(state) ? <Fill view={state.view} url={state.url} canEdit={canEdit} onSaved={state.reload} /> : <Waiting state={state} />;
}

type Draft = Record<string, { adults: string; children: string }>;

function Fill({ view, url, canEdit, onSaved }: Common) {
  const { today, packages } = view;
  const confirm = useConfirm();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(shiftIsoDate(today, { days: 364 }));
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<string[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const of = (p: Pkg) => draft[p.id] ?? { adults: "", children: "" };
  const typed = packages.filter((p) => of(p).adults.trim() || of(p).children.trim());
  // Both boxes are needed: a missing one could only be guessed.
  const wrong = (p: Pkg, key: keyof Places) => typed.includes(p) && !okNumber(of(p)[key]);
  const bad = typed.some((p) => wrong(p, "adults") || wrong(p, "children"));
  const datesOk = Boolean(from && to) && to >= from && from >= today;
  const touched = () => {
    setAsk([]);
    setNote(null);
  };
  const dates = (a: string, b: string) => {
    setFrom(a);
    setTo(b);
    touched();
  };

  async function send(body: object): Promise<FillReply | null> {
    setBusy(true);
    setNote(null);
    setAsk([]);
    try {
      return await put<FillReply>(url, body);
    } catch (e) {
      setNote({ ok: false, text: messageOf(e) });
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function fill(existing?: "replace" | "keep") {
    if (busy || bad || !typed.length || !datesOk) return;
    const reply = await send({ do: "fill", from, to, packages: Object.fromEntries(typed.map((p) => [p.id, { adults: Number(of(p).adults), children: Number(of(p).children) }])), ...(existing ? { existing } : {}) });
    if (!reply) return;
    if (reply.ask.length) return setAsk(reply.ask);
    if (!reply.saved) return setNote({ ok: true, text: "Nothing changed: these dates already had numbers." });
    const what = typed.map((p) => `${p.name} ${persons({ adults: Number(of(p).adults), children: Number(of(p).children) })}`).join("; ");
    setDraft({});
    setNote({ ok: true, text: `Saved: ${what}, ${from === to ? longDay(from) : `${longDay(from)} – ${longDay(to)}`}${existing === "keep" ? " (dates that already had numbers were kept)" : ""}.` });
    onSaved();
  }
  async function clear(p: Pkg) {
    const yes = await confirm({
      title: `Take the limit off “${p.name}”?`,
      text: "All its filled dates and the phone or WhatsApp bookings typed for it are removed at once, and it can be booked online on any date. Online bookings stay.",
      confirmLabel: "Remove its dates",
      danger: true,
    });
    if (!yes) return;
    const reply = await send({ do: "clear", package: p.id });
    if (!reply) return;
    setNote({ ok: true, text: `${p.name} has no limit now.` });
    onSaved();
  }

  return (
    <div className="flex min-w-0 flex-col gap-5 sm:col-span-2">
      {canEdit ? (
        <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
          <legend className="sr-only">Dates</legend>
          <label className="flex flex-col gap-1 text-[0.85rem]">
            From
            <input type="date" value={from} min={today} onChange={(e) => dates(e.target.value, to)} className={`${inputClass(Boolean(from) && from < today)} h-11! w-auto! px-3!`} />
          </label>
          <label className="flex flex-col gap-1 text-[0.85rem]">
            To
            <input type="date" value={to} min={from || today} onChange={(e) => dates(from, e.target.value)} className={`${inputClass(Boolean(to) && to < from)} h-11! w-auto! px-3!`} />
          </label>
          <span className="flex flex-wrap gap-2">
            {RANGES.map((r) => (
              <button key={r.label} type="button" disabled={!from} onClick={() => dates(from, shiftIsoDate(from, { days: r.days - 1 }))} className={`${secondaryButton} h-11! px-4! text-[0.88rem]`}>
                {r.label}
              </button>
            ))}
          </span>
        </fieldset>
      ) : null}
      {canEdit && !datesOk && from && to ? <p className="text-[0.85rem] text-alert">{from < today ? "Dates before today can't be changed." : "The last date can't be before the first."}</p> : null}

      <ul className="flex flex-col gap-2">
        {packages.map((p) => (
          <li key={p.id} className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3 rounded-xl border border-ink/10 bg-white px-4 py-3">
            <span className="min-w-0 flex-1 basis-52 self-center">
              <span className="block font-medium">{p.name}</span>
              <span className={`block text-[0.82rem] ${p.until && p.until < today ? "text-alert" : "text-moss"}`}>{untilText(p.until, today)}</span>
              {canEdit && p.until ? (
                <button type="button" disabled={busy} onClick={() => void clear(p)} className="mt-0.5 cursor-pointer text-[0.82rem] text-river underline underline-offset-4">
                  Remove its limit
                </button>
              ) : null}
            </span>
            {canEdit ? (
              <fieldset disabled={busy} className="flex gap-3">
                <legend className="sr-only">{p.name}</legend>
                {(["adults", "children"] as const).map((key) => (
                  <NumberBox
                    key={key}
                    label={key === "adults" ? "Adults" : "Children"}
                    name={p.name}
                    value={of(p)[key]}
                    bad={wrong(p, key)}
                    onChange={(v) => {
                      setDraft((d) => ({ ...d, [p.id]: { ...of(p), [key]: v } }));
                      touched();
                    }}
                  />
                ))}
              </fieldset>
            ) : null}
          </li>
        ))}
      </ul>

      {ask.length ? (
        <div role="alert" className="rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.9rem]">
          <p className="font-semibold">Some of these dates already have other numbers</p>
          <ul className="mt-1 text-moss">
            {ask.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void fill("keep")} className={primaryButton}>
              Keep those, fill the rest
            </button>
            <button type="button" disabled={busy} onClick={() => void fill("replace")} className={secondaryButton}>
              Replace them
            </button>
            <button type="button" disabled={busy} onClick={() => setAsk([])} className="cursor-pointer px-3 text-river underline-offset-4 hover:underline">
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {bad ? <p className="text-[0.85rem] text-alert">Fill in both boxes of a package, with numbers from 0 to {MAX_PLACES}. 0 = none.</p> : null}
      <div role="status" className="empty:hidden">
        {note ? <p className={note.ok ? successBox : errorBox}>{note.text}</p> : null}
      </div>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" disabled={busy || bad || !typed.length || !datesOk} onClick={() => void fill()} className={primaryButton}>
            {busy ? <span className={spinner} aria-hidden="true" /> : null}
            Fill these dates
          </button>
          <span className="text-[0.85rem] text-moss">Saved at once. Empty boxes leave that package as it is.</span>
        </div>
      ) : (
        <p className="text-[0.85rem] text-moss">You can look, but not change these numbers.</p>
      )}
    </div>
  );
}

// ─── 2. Dates ────────────────────────────────────────────────────────────────

function InventoryDates({ state, canEdit }: { state: TourPlacesState; canEdit: boolean }) {
  return ready(state) ? <Dates view={state.view} url={state.url} canEdit={canEdit} onSaved={state.reload} setFrom={state.setFrom} /> : <Waiting state={state} />;
}

function Dates({ view, url, canEdit, onSaved, setFrom }: Common & { setFrom: (iso: string) => void }) {
  const [pick, setPick] = useState<{ pkg: string; date: string } | null>(null);
  const picked = pick && view.packages.find((p) => p.id === pick.pkg);
  const pickedDay = picked?.days.find((d) => d.date === pick?.date);
  return (
    <div className="flex min-w-0 flex-col gap-5 sm:col-span-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="flex flex-col gap-1 text-[0.85rem]">
          Show from
          <input type="date" value={view.from} onChange={(e) => e.target.value && setFrom(e.target.value)} className={`${inputClass(false)} h-11! w-auto! px-3!`} />
        </label>
        <span className="flex gap-2">
          <button type="button" onClick={() => setFrom(shiftIsoDate(view.from, { days: -14 }))} className={`${secondaryButton} h-11! px-4!`}>
            Earlier
          </button>
          <button type="button" onClick={() => setFrom(shiftIsoDate(view.from, { days: 14 }))} className={`${secondaryButton} h-11! px-4!`}>
            Later
          </button>
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white">
        <table className="w-full min-w-[72rem] border-collapse text-[0.82rem] tabular-nums">
          <caption className="sr-only">Free of how many places, by package and date</caption>
          <thead>
            <tr className="border-b border-ink/10">
              <th scope="col" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium">
                Package
              </th>
              {view.dates.map((d) => (
                <th key={d} scope="col" className="px-1 py-2 text-center font-medium">
                  <span className="block text-[0.72rem] font-normal text-moss">{d === view.today ? "Today" : format(d, { weekday: "short" })}</span>
                  {shortDay(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.packages.map((p) => (
              <tr key={p.id} className="border-b border-ink/10 last:border-0">
                <th scope="row" className="sticky left-0 z-10 max-w-44 min-w-36 bg-white px-3 py-2 text-left font-medium">
                  {p.name}
                </th>
                {p.days.map((d) => (
                  <td key={d.date} className="p-1">
                    <DayCell d={d} limited={Boolean(p.until)} label={`${p.name} on ${longDay(d.date)}`} on={pick?.pkg === p.id && pick.date === d.date} onClick={() => setPick({ pkg: p.id, date: d.date })} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[0.82rem] text-moss">
        Each box: free of how many can start that day, A = adults and C = children. Click one to see who booked, change its numbers, or add bookings taken by phone or WhatsApp.
      </p>

      {picked && pickedDay ? (
        <DayPanel
          key={`${picked.id}|${pickedDay.date}`}
          pkg={picked}
          d={pickedDay}
          view={view}
          canEdit={canEdit}
          url={url}
          onSaved={onSaved}
        />
      ) : null}
    </div>
  );
}

function DayCell({ d, limited, label, on, onClick }: { d: PlacesDay; limited: boolean; label: string; on: boolean; onClick: () => void }) {
  const free = freeOf(d);
  const tone = !free
    ? "bg-ink/[0.04] text-moss"
    : free.adults < 0 || free.children < 0
      ? "bg-alert text-white"
      : free.adults === 0
        ? "bg-ink text-cloud"
        : free.adults <= FEW_PLACES && free.adults < d.total!.adults
          ? "bg-[#fdebd3] text-[#9a4a06]"
          : "bg-fog text-ink";
  const empty = limited ? "Closed" : "No limit";
  const booked = d.booked.adults + d.booked.children;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${label}: ${free && d.total ? `${free.adults} of ${d.total.adults} adult places and ${free.children} of ${d.total.children} child places free` : limited ? "not filled in, can't be booked online" : "no limit"}${booked ? `, ${persons(d.booked)} booked online` : ""}`}
      onClick={onClick}
      className={`flex min-h-12 w-full cursor-pointer flex-col items-center justify-center rounded-lg px-1 py-1 leading-snug whitespace-nowrap transition-shadow hover:ring-2 hover:ring-ink/20 ${tone} ${on ? "ring-2 ring-river" : ""}`}
    >
      {free && d.total ? (
        <>
          <span className="font-semibold">
            A {free.adults}/{d.total.adults}
          </span>
          <span className="font-semibold">
            C {free.children}/{d.total.children}
          </span>
        </>
      ) : (
        <>
          <span className="text-[0.75rem]">{empty}</span>
          {booked ? <span className="text-[0.7rem]">{booked} booked</span> : null}
        </>
      )}
    </button>
  );
}

/** One package on the day clicked: who booked, and its numbers. */
function DayPanel({ pkg, d, view, canEdit, url, onSaved }: { pkg: Pkg; d: PlacesDay } & Common) {
  const confirm = useConfirm();
  const [box, setBox] = useState({
    adults: d.total ? String(d.total.adults) : "",
    children: d.total ? String(d.total.children) : "",
    offlineAdults: String(d.offline.adults),
    offlineChildren: String(d.offline.children),
  });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const free = freeOf(d);
  const bookings = view.bookings?.filter((b) => b.packageId === pkg.id && b.date === d.date) ?? null;
  const booked = d.booked.adults + d.booked.children;
  const bad = Object.values(box).some((v) => !okNumber(v));
  const same = d.total && Number(box.adults) === d.total.adults && Number(box.children) === d.total.children && Number(box.offlineAdults) === d.offline.adults && Number(box.offlineChildren) === d.offline.children;

  async function save() {
    if (busy || bad) return;
    // The first date of a package without a limit closes all its others.
    if (
      !pkg.until &&
      !(await confirm({
        title: `Limit “${pkg.name}” from now on?`,
        text: "It has no dates filled in, so it can be booked on any date. Once this day is filled in, only filled dates can be booked online. To fill many dates, use Fill dates above.",
        confirmLabel: "Save this day",
      }))
    )
      return;
    setBusy(true);
    setNote(null);
    try {
      await put<FillReply>(url, { do: "day", package: pkg.id, date: d.date, adults: Number(box.adults), children: Number(box.children), offlineAdults: Number(box.offlineAdults), offlineChildren: Number(box.offlineChildren) });
      setNote({ ok: true, text: `Saved for ${longDay(d.date)}.` });
      onSaved();
    } catch (e) {
      setNote({ ok: false, text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof box, label: string) => (
    <NumberBox
      label={label}
      value={box[key]}
      bad={box[key] !== "" && !okNumber(box[key])}
      onChange={(v) => {
        setBox((b) => ({ ...b, [key]: v }));
        setNote(null);
      }}
    />
  );

  return (
    <section aria-label={`${pkg.name}, ${longDay(d.date)}`} className="flex flex-col gap-4 rounded-xl border border-ink/10 bg-fog/40 p-4 sm:p-5">
      <div>
        <h3 className="font-display text-[1.1rem] font-semibold">
          {pkg.name} · {longDay(d.date)}
        </h3>
        <p className="text-[0.9rem] text-moss">
          {!free ? (pkg.until ? "Not filled in: can't be booked online" : "No limit") : free.adults < 0 || free.children < 0 ? <strong className="text-alert">Overbooked</strong> : `${persons(free)} free`} · {persons(d.booked)} booked online
          {d.waiting ? ` (${d.waiting} ${d.waiting === 1 ? "booking" : "bookings"} waiting for payment)` : ""}
        </p>
      </div>

      {bookings?.length ? (
        <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white text-[0.88rem]">
          {bookings.map((b) => (
            <li key={b.ref} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
              <Link href={`${ADMIN_PATHS.bookings}${b.ref}/`} target="_blank" className="font-mono font-semibold text-river hover:underline">
                {b.ref}
              </Link>
              <span>{b.name}</span>
              <span className="text-moss">{persons(b)}</span>
              {b.waiting ? <span className="rounded-full bg-[#fdebd3] px-2 py-0.5 text-[0.75rem] font-semibold text-[#9a4a06]">waiting for payment</span> : null}
            </li>
          ))}
        </ul>
      ) : bookings === null && booked ? (
        <p className="text-[0.85rem] text-moss">Who booked is shown only to staff with “Cab enquiries &amp; bookings” access.</p>
      ) : null}

      {d.date < view.today ? (
        <p className="text-[0.85rem] text-moss">Days before today can&apos;t be changed.</p>
      ) : canEdit ? (
        <>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
            <fieldset disabled={busy}>
              <legend className="mb-1.5 text-[0.88rem] font-medium">Places on this day</legend>
              <span className="flex gap-3">
                {field("adults", "Adults")}
                {field("children", "Children")}
              </span>
            </fieldset>
            <fieldset disabled={busy}>
              <legend className="mb-1.5 text-[0.88rem] font-medium">Booked by phone or WhatsApp</legend>
              <span className="flex gap-3">
                {field("offlineAdults", "Adults")}
                {field("offlineChildren", "Children")}
              </span>
            </fieldset>
            <button type="button" disabled={busy || bad || Boolean(same)} onClick={() => void save()} className={primaryButton}>
              {busy ? <span className={spinner} aria-hidden="true" /> : null}
              Save this day
            </button>
          </div>
          <p className="text-[0.82rem] text-moss">0 adults closes the date. Saved at once: no need to save the tour.</p>
        </>
      ) : null}
      <div role="status" className="empty:hidden">
        {note ? <p className={note.ok ? successBox : errorBox}>{note.text}</p> : null}
      </div>
    </section>
  );
}
