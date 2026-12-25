"use client";

/**
 * Admin → Cab inventory, one city, in three steps shown one at a time (client request, 25 Dec 2026):
 * 1. Number of cabs: the normal number of every cab.
 * 2. Extra charges: per cab, for trips starting in the city (city-charges.tsx).
 * 3. Special dates: a 14-day table (each cab: free of how many, booked, dates with their own number
 *    marked) and a form to change one date or a range. Clicking a day fills the form and lists that
 *    day's bookings.
 * Saves reload the page's numbers. What is typed in a step stays while another one is open.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { card, errorBox, inputClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { ArrowUpRightIcon, CheckIcon } from "@/ui/icons";
import { MAX_CABS, type CityDayCab, type CityStock } from "../../cab-inventory.types";
import { FEW_LEFT } from "../../stock-pools";
import { ChargesCard } from "./city-charges";
import { messageOf, put } from "./city-stock-api";

const dayName = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const dayNum = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const longDate = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const short = (name: string) => name.replace(/\s*\/\s*Similar$/i, "");
const okNumber = (s: string) => /^\d{1,3}$/.test(s.trim()) && Number(s) <= MAX_CABS;


const PLURAL = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** `nav`: the date buttons over the table (they reload the page, so it says which step to open). */
export function CityStockEditor({ data, step: first, nav }: { data: CityStock; step: 1 | 2 | 3; nav: React.ReactNode }) {
  const [step, setStep] = useState(first);
  const [unsaved, setUnsaved] = useState<{ 1?: boolean; 2?: boolean }>({});
  const city = data.city!;
  const total = data.cabs.reduce((n, c) => n + c.normal, 0);
  const charged = Object.keys(data.charges?.[city.id] ?? {}).length;
  const special = data.cabs.reduce((n, c) => n + c.days.filter((d) => d.changed).length, 0);
  const steps = [
    { id: 1 as const, title: "Number of cabs", done: total > 0, text: total ? PLURAL(total, "cab") : "Not set" },
    { id: 2 as const, title: "Extra charges", done: charged > 0, text: !data.charges ? "No access" : charged ? `Set for ${charged} of ${PLURAL(data.cabs.length, "cab")}` : "Not set" },
    { id: 3 as const, title: "Special dates", done: special > 0, text: special ? `${special} changed in these 14 days` : "Only if a date differs" },
  ];

  if (!data.cabs.length) {
    return (
      <p className={`${card} p-5 text-moss`}>
        No cab types yet. Add them in{" "}
        <Link href={`${ADMIN_PATHS.cabFares}vehicles/`} className="text-river underline underline-offset-4">
          Cab fares → Cab types
        </Link>{" "}
        first, then come back to set how many {city.name} has.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label={`Steps for ${city.name}`}>
        <ol className="grid gap-2 sm:grid-cols-3">
          {steps.map((s) => {
            const on = s.id === step;
            const dirty = s.id !== 3 && unsaved[s.id];
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  aria-current={on ? "step" : undefined}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors ${on ? "border-river bg-river text-cloud" : "border-ink/10 bg-white hover:border-ink/30"}`}
                >
                  <span className={`grid size-8 shrink-0 place-items-center rounded-full text-[0.9rem] font-semibold ${s.done ? "bg-jade text-river-deep" : on ? "bg-white/15" : "bg-fog text-moss"}`}>
                    {s.done ? <CheckIcon title={`Step ${s.id}, filled in`} /> : s.id}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">{s.id}. {s.title}</span>
                    <span className={`block text-[0.8rem] ${on ? "text-cloud/75" : "text-moss"}`}>{dirty ? "Not saved yet" : s.text}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <div hidden={step !== 1}>
        <NormalCard data={data} onDirty={(on) => setUnsaved((u) => ({ ...u, 1: on }))} onNext={() => setStep(2)} />
      </div>
      <div hidden={step !== 2}>
        <ChargesCard data={data} onDirty={(on) => setUnsaved((u) => ({ ...u, 2: on }))} />
      </div>
      <div hidden={step !== 3}>
        <DatesStep data={data} nav={nav} />
      </div>
    </div>
  );
}

function DatesStep({ data, nav }: { data: CityStock; nav: React.ReactNode }) {
  const [pick, setPick] = useState<{ cab: string; date: string } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const city = data.city!;
  return (
    <div className="flex flex-col gap-6">
      {nav}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
            {city.name} · {dayNum(data.days[0]!)} – {dayNum(data.days.at(-1)!)}
          </h2>
          <Legend />
        </div>
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[60rem] border-collapse text-[0.82rem] tabular-nums">
            <thead>
              <tr className="border-b border-ink/10">
                <th scope="col" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium">
                  Cab
                </th>
                {data.days.map((d) => (
                  <th key={d} scope="col" className={`px-1.5 py-2 text-center font-medium ${d === data.today ? "bg-river/8" : ""}`}>
                    <span className="block text-[0.72rem] font-normal text-moss">{d === data.today ? "Today" : dayName(d)}</span>
                    {dayNum(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.cabs.map((c) => (
                <tr key={c.key} className="border-b border-ink/10 last:border-0">
                  <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-normal">
                    <span className="block font-medium">{short(c.name)}</span>
                    <span className="text-[0.75rem] text-moss">
                      normal {c.normal}
                      {c.hidden ? " · hidden" : ""}
                    </span>
                  </th>
                  {c.days.map((day, i) => {
                    const date = data.days[i]!;
                    const on = pick?.cab === c.key && pick.date === date;
                    return (
                      <td key={date} className={`p-1 ${date === data.today ? "bg-river/8" : ""}`}>
                        <Cell
                          day={day}
                          on={on}
                          label={`${short(c.name)} on ${longDate(date)}`}
                          onClick={() => {
                            setPick({ cab: c.key, date });
                            requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[0.8rem] text-moss">
          Every online booking starting anywhere in {city.name} (e.g. {city.name} Airport, a {city.name} hotel) takes one of these cabs. Phone bookings are not counted.
        </p>
      </section>

      <div ref={formRef} className="scroll-mt-28">
        <DatesCard key={pick ? `${pick.cab}|${pick.date}` : "none"} data={data} pick={pick} />
      </div>
    </div>
  );
}

function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.78rem] text-moss">
      <span>free of how many</span>
      <span className="flex items-center gap-1.5">
        <span className="font-semibold text-river">✎</span> own number that day
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-[#f4c58a]" /> {FEW_LEFT} or fewer free
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-ink" /> full
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-alert" /> overbooked
      </span>
    </p>
  );
}

/** One day of one cab: "4 / 6", coloured by how full it is; ✎ when the date has its own number. */
function Cell({ day, on, label, onClick }: { day: CityDayCab; on: boolean; label: string; onClick: () => void }) {
  const none = day.count === 0 && day.booked === 0;
  const tone =
    day.free < 0
      ? "bg-alert text-white"
      : none
        ? "bg-ink/[0.04] text-moss"
        : day.free === 0
          ? "bg-ink text-cloud"
          : day.free <= FEW_LEFT
            ? "bg-[#fdebd3] text-[#9a4a06]"
            : "bg-fog text-ink";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={`${label}: ${none ? "none" : `${day.free} of ${day.count} free, ${day.booked} booked`}${day.changed ? ", own number this day" : ""}`}
      className={`flex w-full cursor-pointer flex-col items-center rounded-lg px-1 py-1.5 leading-tight transition-shadow hover:ring-2 hover:ring-ink/20 ${tone} ${on ? "ring-2 ring-river" : ""}`}
    >
      <span className="font-semibold">
        {none ? "–" : `${day.free} / ${day.count}`}
        {day.changed ? <span className={`ml-0.5 ${day.free < 0 || (day.free === 0 && !none) ? "" : "text-river"}`}>✎</span> : null}
      </span>
      <span className="text-[0.7rem] opacity-75">{day.booked ? `${day.booked} booked` : " "}</span>
    </button>
  );
}

/** The normal number of every cab: used on every date without its own number. */
function NormalCard({ data, onDirty, onNext }: { data: CityStock; onDirty: (dirty: boolean) => void; onNext: () => void }) {
  const router = useRouter();
  const city = data.city!;
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(data.cabs.map((c) => [c.key, String(c.normal)])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bad = data.cabs.filter((c) => !okNumber(draft[c.key] ?? ""));
  const changed = data.cabs.some((c) => Number(draft[c.key]) !== c.normal);

  async function save() {
    if (bad.length || busy) return;
    // Nothing to save: the button just goes on.
    if (!changed) return onNext();
    setBusy(true);
    setError(null);
    try {
      await put(`${ADMIN_API}/cab-inventory/`, {
        city: city.id,
        normal: Object.fromEntries(data.cabs.map((c) => [c.key, Number(draft[c.key])])),
        before: Object.fromEntries(data.cabs.map((c) => [c.key, c.normal])),
      });
      onDirty(false);
      router.refresh();
      onNext();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className={`${card} flex flex-col gap-4 p-5`}
    >
      <div>
        <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">How many cabs in {city.name}</h2>
        <p className="text-[0.88rem] text-moss">The number on a normal day. 0 = none: customers can only send a query for that cab.</p>
      </div>
      <fieldset disabled={!data.canEdit || busy} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">Cabs</legend>
        {data.cabs.map((c) => (
          <label key={c.key} className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
            <span className="text-[0.92rem]">
              {c.name}
              {c.hidden ? <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] text-moss">Hidden</span> : null}
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_CABS}
              value={draft[c.key] ?? ""}
              onChange={(e) => {
                const next = { ...draft, [c.key]: e.target.value };
                setDraft(next);
                onDirty(data.cabs.some((x) => Number(next[x.key]) !== x.normal));
              }}
              aria-invalid={bad.includes(c) || undefined}
              className={`${inputClass(bad.includes(c))} h-10! w-20! px-2! text-right`}
            />
          </label>
        ))}
      </fieldset>
      {error ? <p className={errorBox}>{error}</p> : null}
      {data.canEdit ? (
        <div>
          <button type="submit" disabled={busy || bad.length > 0} className={primaryButton}>
            {busy ? <span className={spinner} aria-hidden="true" /> : null}
            {changed ? "Save and go to extra charges" : "Next: extra charges"}
          </button>
        </div>
      ) : (
        <p className="text-[0.85rem] text-moss">You can look, but changing numbers needs “Cab inventory” edit access.</p>
      )}
    </form>
  );
}

/** Change one cab on a date or a range; filled from the day clicked, with that day's bookings. */
function DatesCard({ data, pick }: { data: CityStock; pick: { cab: string; date: string } | null }) {
  const router = useRouter();
  const city = data.city!;
  const first = pick ?? { cab: data.cabs[0]?.key ?? "", date: data.today };
  const startDate = first.date < data.today ? data.today : first.date;
  const [cab, setCab] = useState(first.cab);
  const [from, setFrom] = useState(startDate);
  const [to, setTo] = useState(startDate);
  const row = data.cabs.find((c) => c.key === cab);
  const shownDay = pick ? row?.days[data.days.indexOf(pick.date)] : undefined;
  const [count, setCount] = useState(String(shownDay?.count ?? row?.normal ?? 0));
  const [busy, setBusy] = useState<"save" | "normal" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const datesOk = !!from && !!to && to >= from && from >= data.today;

  async function save(next: number | null) {
    if (busy || !datesOk || (next !== null && !okNumber(count))) return;
    setBusy(next === null ? "normal" : "save");
    setError(null);
    setDone(null);
    try {
      await put(`${ADMIN_API}/cab-inventory/dates/`, { city: city.id, vehicle: cab, from, to, count: next });
      const when = from === to ? longDate(from) : `${longDate(from)} – ${longDate(to)}`;
      setDone(next === null ? `${short(row?.name ?? cab)} on ${when} is back to the normal number (${row?.normal ?? 0}).` : `${short(row?.name ?? cab)} on ${when}: ${next}.`);
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const dayBookings = pick && data.bookings ? data.bookings.filter((b) => b.cab === pick.cab && b.date === pick.date) : null;

  return (
    <section className={`${card} flex flex-col gap-4 p-5`}>
      <div>
        <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
          {pick && shownDay ? `${short(row?.name ?? pick.cab)} · ${longDate(pick.date)}` : "Change a date or a range of dates"}
        </h2>
        {pick && shownDay ? (
          <p className="text-[0.9rem] text-moss">
            {shownDay.count} cab{shownDay.count === 1 ? "" : "s"} {shownDay.changed ? `on this date (normal ${row?.normal ?? 0})` : "(the normal number)"} · {shownDay.booked} booked
            {shownDay.waiting ? ` (${shownDay.waiting} waiting for payment)` : ""} ·{" "}
            {shownDay.free < 0 ? <strong className="text-alert">overbooked by {-shownDay.free}</strong> : `${shownDay.free} free`}
          </p>
        ) : (
          <p className="text-[0.9rem] text-moss">Or click a day in the table. E.g. Dzire, 25 Dec – 31 Dec, 3 cabs.</p>
        )}
      </div>

      {dayBookings ? (
        dayBookings.length ? (
          <ul className="flex flex-col divide-y divide-ink/10 rounded-xl border border-ink/10 bg-fog/40 text-[0.88rem]">
            {dayBookings.map((b, i) => (
              <li key={`${b.ref}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                <Link href={`${ADMIN_PATHS.bookings}${b.ref}/`} className="flex items-center gap-1 font-mono font-semibold text-river hover:underline">
                  {b.ref}
                  <ArrowUpRightIcon className="text-[0.8em]" />
                </Link>
                <span>{b.name}</span>
                <span className="text-moss">{b.trip}</span>
                <span className="text-moss">
                  pickup {b.pickupDate} {b.pickupTime}
                </span>
                {b.waiting ? <span className="rounded-full bg-[#fdebd3] px-2 py-0.5 text-[0.75rem] font-semibold text-[#9a4a06]">waiting for payment</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.88rem] text-moss">No bookings use this cab on this day.</p>
        )
      ) : pick && shownDay?.booked ? (
        <p className="text-[0.85rem] text-moss">Who booked is shown only to staff with “Cab enquiries &amp; bookings” access.</p>
      ) : null}

      {data.canEdit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(Number(count));
          }}
          className="flex flex-col gap-3"
        >
          <fieldset disabled={!!busy} className="flex flex-wrap items-end gap-3">
            <legend className="sr-only">Change dates</legend>
            <label className="flex flex-col gap-1 text-[0.85rem]">
              Cab
              <select value={cab} onChange={(e) => setCab(e.target.value)} className={`${inputClass()} h-11! w-auto! appearance-auto px-3!`}>
                {data.cabs.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[0.85rem]">
              From
              <input type="date" value={from} min={data.today} onChange={(e) => setFrom(e.target.value)} className={`${inputClass()} h-11! w-auto! px-3!`} />
            </label>
            <label className="flex flex-col gap-1 text-[0.85rem]">
              To
              <input type="date" value={to} min={from || data.today} onChange={(e) => setTo(e.target.value)} className={`${inputClass(!!to && to < from)} h-11! w-auto! px-3!`} />
            </label>
            <label className="flex flex-col gap-1 text-[0.85rem]">
              Cabs
              <input type="number" inputMode="numeric" min={0} max={MAX_CABS} value={count} onChange={(e) => setCount(e.target.value)} className={`${inputClass(!okNumber(count))} h-11! w-24! px-3! text-right`} />
            </label>
            <button type="submit" disabled={!!busy || !datesOk || !okNumber(count)} className={primaryButton}>
              {busy === "save" ? <span className={spinner} aria-hidden="true" /> : null}
              Save these dates
            </button>
            <button type="button" disabled={!!busy || !datesOk} onClick={() => void save(null)} className={secondaryButton}>
              {busy === "normal" ? <span className={spinner} aria-hidden="true" /> : null}
              Back to normal number
            </button>
          </fieldset>
          {pick && pick.date < data.today ? <p className="text-[0.85rem] text-moss">Days before today can&apos;t be changed; the form starts from today.</p> : null}
          {!datesOk && from && to ? <p className="text-[0.85rem] text-alert">{from < data.today ? "Dates before today can't be changed." : "The last date can't be before the first."}</p> : null}
          {error ? <p className={errorBox}>{error}</p> : null}
          {done ? <p className={successBox}>Saved: {done}</p> : null}
        </form>
      ) : null}
    </section>
  );
}
