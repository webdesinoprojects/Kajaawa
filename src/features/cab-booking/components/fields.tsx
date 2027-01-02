"use client";

/**
 * Fields for the booking box, each a tall box with a small label on top:
 *  - CityField: type to get suggestions (keyboard: ↑ ↓ Enter Esc).
 *  - WhenField: one popover with a calendar and a list of times, or two boxes
 *    ("split") for date and time. Earlier-than-notice and too-far dates are off;
 *    times outside the cab service hours either ask the customer to call (most
 *    services) or are not offered at all (hourly).
 *  - ChoiceField: a dropdown in the same box (our own list, keyboard friendly).
 */
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import * as Select from "@radix-ui/react-select";
import { useCallback, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DayPicker } from "react-day-picker";
import type { CabSettings, Service } from "@/content/cab-booking/schema";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, ChevronDownIcon, PhoneIcon } from "@/ui/icons";
import { BottomSheet, PhoneCalendar, SheetButton, useIsPhone } from "@/ui/calendar-sheet";
import { useBackToClose } from "@/ui/use-back-to-close";
import { clock, dateLabel, earliest, lastDate, minutesOf, outsideServiceHours, serviceHoursMessage, timeLabel, timeOf, toWhen, type When } from "../rules";

/* Inside the cab search form ([data-compact]) the boxes are lower on phones (client request, 26 Dec 2026). */
const BOX =
  "group/field relative flex min-h-[4.25rem] w-full min-w-0 flex-col justify-end rounded-xl border border-ink/12 bg-cloud px-4 pt-6 pb-2.5 text-left max-sm:in-data-compact:min-h-[3.25rem] max-sm:in-data-compact:px-3.5 max-sm:in-data-compact:pt-5 max-sm:in-data-compact:pb-1.5 transition-colors hover:border-ink/30 focus-within:border-ink data-[state=open]:border-ink";
const LABEL = "pointer-events-none absolute top-2.5 left-4 text-[0.75rem] font-medium text-moss max-sm:in-data-compact:top-1.5 max-sm:in-data-compact:left-3.5 max-sm:in-data-compact:text-[0.7rem]";
const VALUE = "truncate font-display text-[1.02rem] font-semibold tracking-[-0.01em] max-sm:in-data-compact:text-[0.95rem]";

/* ------------------------------------------------------------------ City */

type CityProps = { label: string; value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; /** Extra control on the box (the From/To swap). */ action?: React.ReactNode };

/** Phones: the box opens a full-screen picker (keyboard up, suggestions under it). Tablet up: type in place. */
export function CityField(props: CityProps) {
  return (
    <div className="relative min-w-0">
      <div className="max-sm:hidden">
        <CityInput {...props} />
      </div>
      <div className="sm:hidden">
        <CityPicker {...props} />
      </div>
      {props.action}
    </div>
  );
}

function CityPicker({ label, value, onChange, options, placeholder = "Type a city" }: CityProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  useBackToClose(open, () => setOpen(false));
  const q = query.trim().toLowerCase();
  const list = useMemo(() => {
    if (!q) return options;
    const starts = options.filter((o) => o.toLowerCase().startsWith(q));
    const contains = options.filter((o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q));
    return [...starts, ...contains];
  }, [options, q]);
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setQuery(value);
      }}
    >
      <Dialog.Trigger className={`${BOX} cursor-pointer`}>
        <span className={LABEL}>{label}</span>
        <span className={value ? VALUE : "truncate text-[0.95rem] text-moss/60"}>{value || placeholder}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[70] flex flex-col bg-fog text-ink focus:outline-none motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <div className="flex items-center gap-2 border-b border-ink/10 p-3">
            <Dialog.Close aria-label="Back" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-xl hover:bg-ink/8">
              <ArrowLeftIcon />
            </Dialog.Close>
            <label className="flex min-w-0 flex-1 flex-col rounded-xl border border-river bg-white/70 px-3.5 py-1.5">
              <span className="text-[0.7rem] font-semibold tracking-wide text-river uppercase">{label}</span>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && list[0]) {
                    e.preventDefault();
                    pick(list[0]);
                  }
                }}
                placeholder={placeholder}
                autoComplete="off"
                enterKeyHint="done"
                className="w-full bg-transparent font-display text-[1.05rem] font-semibold outline-none placeholder:font-sans placeholder:font-normal placeholder:text-moss/60"
              />
            </label>
          </div>
          <ul className="scrollbar-none flex-1 overflow-y-auto overscroll-contain p-2">
            {list.map((o) => (
              <li key={o}>
                <button type="button" onClick={() => pick(o)} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3.5 text-left hover:bg-ink/5">
                  <PinGlyph />
                  <span className="text-[1rem]">
                    {q && o.toLowerCase().startsWith(q) ? (
                      <>
                        <strong className="font-semibold">{o.slice(0, q.length)}</strong>
                        {o.slice(q.length)}
                      </>
                    ) : (
                      o
                    )}
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 ? <li className="px-3 py-6 text-moss">We don&apos;t serve that place online yet. Please call us.</li> : null}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CityInput({ label, value, onChange, options, placeholder = "Type a city" }: CityProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const blurTimer = useRef<number>(0);
  const q = value.trim().toLowerCase();
  const list = useMemo(() => {
    const starts = options.filter((o) => o.toLowerCase().startsWith(q));
    const contains = options.filter((o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, 8);
  }, [options, q]);
  const show = open && list.length > 0 && !(list.length === 1 && list[0]!.toLowerCase() === q);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className={BOX}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${id}-${active}` : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          blurTimer.current = window.setTimeout(() => setOpen(false), 120);
        }}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % list.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a <= 0 ? list.length - 1 : a - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(list[active]!);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={`${VALUE} w-full bg-transparent placeholder:font-sans placeholder:text-[0.95rem] placeholder:font-normal placeholder:text-moss/60 focus:outline-none`}
      />
      {show ? (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl bg-ink p-1.5 text-fog shadow-[0_24px_60px_-20px_rgb(8_44_41/0.6)]">
          {list.map((o, i) => (
            <li
              key={o}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-[0.95rem] aria-selected:bg-white/10 hover:bg-white/10"
            >
              <PinGlyph />
              {o}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ When */

const STEP = 15;
const DAY_CLASSES = {
  root: "relative font-sans",
  months: "flex flex-col",
  month: "flex flex-col gap-1.5",
  month_caption: "flex h-8 items-center px-1",
  caption_label: "font-display text-base font-semibold",
  nav: "absolute top-0 right-0 flex gap-1",
  button_previous: "grid size-8 cursor-pointer place-items-center rounded-full text-fog/80 hover:bg-white/10 disabled:opacity-25",
  button_next: "grid size-8 cursor-pointer place-items-center rounded-full text-fog/80 hover:bg-white/10 disabled:opacity-25",
  month_grid: "border-collapse",
  weekdays: "flex",
  weekday: "label w-9 pb-1 text-center text-jade",
  week: "flex",
  day: "w-9 px-0.5",
  day_button: "grid size-8 cursor-pointer place-items-center rounded-full font-mono text-[0.85rem] tabular-nums transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-mandarin",
  today: "[&>button]:ring-1 [&>button]:ring-jade",
  selected: "[&>button]:bg-mandarin [&>button]:text-ink [&>button]:hover:bg-mandarin",
  disabled: "[&>button]:pointer-events-none [&>button]:opacity-25",
  outside: "invisible",
};
const toDate = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type WhenProps = {
  label: string | [string, string];
  /** null until the browser knows today's date (first paint shows the default as text). */
  value: When | null;
  onChange: (w: When) => void;
  service: Service;
  settings: CabSettings;
  /** "return" allows 30 more days and starts no earlier than `after`. */
  kind?: "pickup" | "return";
  after?: When;
  split?: boolean;
  /** Ask the customer to call (a time outside service hours was tapped). */
  onOutOfHours: () => void;
};

export function WhenField(props: WhenProps) {
  if (!props.value) return <WhenPlaceholder label={props.label} split={!!props.split} hour={props.settings.defaultPickupHour} />;
  return <WhenPicker {...props} value={props.value} />;
}

function WhenPlaceholder({ label, split, hour }: { label: string | [string, string]; split: boolean; hour: number }) {
  const [dl, tl] = Array.isArray(label) ? label : [label, label];
  const time = timeLabel(timeOf(hour * 60));
  if (split)
    return (
      <>
        <span data-half="" className={BOX}>
          <span className={LABEL}>{dl}</span>
          <span className={VALUE}>Tomorrow</span>
        </span>
        <span data-half="" className={BOX}>
          <span className={LABEL}>{tl}</span>
          <span className={VALUE}>{time}</span>
        </span>
      </>
    );
  return (
    <span className={BOX}>
      <span className={LABEL}>{dl}</span>
      <span className={VALUE}>
        Tomorrow <span className="font-sans font-normal text-moss">· {time}</span>
      </span>
    </span>
  );
}

function WhenPicker({ label, value, onChange, service, settings, kind = "pickup", after, split = false, onOutOfHours }: WhenProps & { value: When }) {
  const [open, setOpen] = useState<null | "both" | "date" | "time">(null);
  // Draft holds the in-progress date/time until the visitor clicks Done.
  const [draft, setDraft] = useState<When>(value);
  // Phones: the "date & time" box opens one sheet with two steps.
  const [step, setStep] = useState<"date" | "time">("date");
  const phone = useIsPhone();
  const now = useNow();

  const startOpen = (which: "both" | "date" | "time") => {
    setDraft(value);
    if (which === "both") setStep("date");
    setOpen(which);
  };
  const openAs = (which: "both" | "date" | "time") => (next: boolean) => {
    if (next) startOpen(which);
    else setOpen(null);
  };
  const confirm = () => {
    onChange(draft);
    setOpen(null);
  };

  const first = useMemo(() => {
    const e = toWhen(earliest(settings, now));
    return after && after.date > e.date ? after.date : e.date;
  }, [settings, now, after]);
  const last = lastDate(settings, kind, now);

  const slotsFor = useCallback(
    (date: string) => {
      const min = toWhen(earliest(settings, now));
      const out: { time: string; soon: boolean; night: boolean }[] = [];
      for (let m = 0; m < 1440; m += STEP) {
        const time = timeOf(m);
        const soon = date < min.date || (date === min.date && minutesOf(time) < minutesOf(min.time)) || (after ? date === after.date && minutesOf(time) <= minutesOf(after.time) + 60 : false);
        const night = outsideServiceHours(time, service, settings);
        // Hourly: outside-hours times are simply not offered.
        if (night && service === "hourly") continue;
        out.push({ time, soon, night });
      }
      return out;
    },
    [settings, service, now, after],
  );

  // Times for the draft day, each marked usable / too soon / outside hours.
  const slots = useMemo(() => slotsFor(draft.date), [draft.date, slotsFor]);

  const pickDateDraft = (d: Date) => {
    const date = toIso(d);
    const daySlots = slotsFor(date);
    const current = daySlots.find((s) => s.time === draft.time);
    const nextTime =
      current && !current.soon
        ? draft.time
        : (daySlots.find((s) => !s.soon && !s.night) ?? daySlots.find((s) => !s.soon))?.time ?? draft.time;
    setDraft({ date, time: nextTime });
  };

  const pickTime = (s: { time: string; soon: boolean; night: boolean }) => {
    if (s.soon) return;
    if (s.night) {
      setOpen(null);
      onOutOfHours();
      return;
    }
    setDraft((d) => ({ ...d, time: s.time }));
  };

  if (phone) {
    const [dl, tl] = Array.isArray(label) ? label : [label, label];
    const pickDate = (d: Date) => {
      pickDateDraft(d);
      if (!split) setStep("time");
    };
    const grid = <PhoneTimeGrid slots={slots} value={draft.time} onPick={pickTime} />;
    const cal = <PhoneCalendar selected={toDate(draft.date)} onSelect={pickDate} from={toDate(first)} to={toDate(last)} />;
    const close = () => setOpen(null);
    const tab = (which: "date" | "time", head: string, text: string) => (
      <button
        type="button"
        role="tab"
        aria-selected={step === which}
        onClick={() => setStep(which)}
        className={`flex flex-1 cursor-pointer flex-col items-start rounded-xl border px-4 py-2.5 text-left transition-colors ${step === which ? "border-ink bg-ink text-fog" : "border-ink/15 bg-fog"}`}
      >
        <span className={`text-[0.75rem] ${step === which ? "text-fog/70" : "text-moss"}`}>{head}</span>
        <span className="font-display font-semibold">{text}</span>
      </button>
    );
    if (split) {
      const isDate = open === "date";
      return (
        <>
          <button type="button" data-half="" className={BOX} onClick={() => startOpen("date")}>
            <span className={LABEL}>{dl}</span>
            <span className={VALUE}>{dateLabel(value.date)}</span>
          </button>
          <button type="button" data-half="" className={BOX} onClick={() => startOpen("time")}>
            <span className={LABEL}>{tl}</span>
            <span className={VALUE}>{timeLabel(value.time)}</span>
          </button>
          <BottomSheet
            open={open !== null}
            onOpenChange={(o) => !o && close()}
            title={isDate ? dl : tl}
            footer={<SheetButton onClick={confirm}>Done</SheetButton>}
          >
            {isDate ? cal : grid}
          </BottomSheet>
        </>
      );
    }
    return (
      <>
        <button type="button" className={BOX} onClick={() => startOpen("both")}>
          <span className={LABEL}>{label as string}</span>
          <span className={VALUE}>
            {dateLabel(value.date)} <span className="font-sans font-normal text-moss">· {timeLabel(value.time)}</span>
          </span>
        </button>
        <BottomSheet
          open={open === "both"}
          onOpenChange={(o) => !o && close()}
          title={label as string}
          footer={<SheetButton onClick={step === "date" ? () => setStep("time") : confirm}>{step === "date" ? "Next: choose time" : "Done"}</SheetButton>}
        >
          <div role="tablist" className="sticky top-0 z-10 -mx-4 mb-3 flex gap-2 bg-cloud px-4 pb-2">
            {tab("date", "Date", dateLabel(draft.date))}
            {tab("time", "Time", timeLabel(draft.time))}
          </div>
          {step === "date" ? cal : grid}
        </BottomSheet>
      </>
    );
  }

  const calendar = (
    <DayPicker
      mode="single"
      selected={toDate(draft.date)}
      onSelect={(d) => d && pickDateDraft(d)}
      disabled={[{ before: toDate(first) }, { after: toDate(last) }]}
      startMonth={toDate(first)}
      endMonth={toDate(last)}
      defaultMonth={toDate(draft.date)}
      weekStartsOn={0}
      showOutsideDays={false}
      components={{ Chevron: ({ orientation }) => (orientation === "left" ? <ArrowLeftIcon /> : <ArrowRightIcon />) }}
      classNames={DAY_CLASSES}
    />
  );
  const times = (
    <ul aria-label="Pickup time" className="scrollbar-none relative flex max-h-[13rem] flex-col gap-0.5 overflow-y-auto pr-1">
      {slots.map((s) => (
        <li key={s.time}>
          <button
            type="button"
            disabled={s.soon}
            aria-pressed={s.time === draft.time}
            onClick={() => pickTime(s)}
            ref={(el) => {
              // Bring the chosen time into view inside the list (never scrolls the page).
              const list = el?.closest("ul");
              if (el && list && s.time === draft.time) list.scrollTop = el.offsetTop - list.clientHeight / 2;
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-1.5 font-mono text-[0.85rem] tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-25 ${
              s.time === draft.time ? "bg-mandarin text-ink" : s.night ? "text-fog/45 hover:bg-white/5" : "hover:bg-white/10"
            }`}
          >
            {timeLabel(s.time)}
            {s.night && !s.soon ? <PhoneIcon className="text-[0.8em]" /> : null}
          </button>
        </li>
      ))}
    </ul>
  );
  const doneButton = (
    <button
      type="button"
      onClick={confirm}
      className="cursor-pointer rounded-full bg-mandarin px-5 py-1.5 font-display text-[0.9rem] font-semibold text-ink transition-transform duration-200 hover:-translate-y-px active:scale-[0.97]"
    >
      Done
    </button>
  );
  // Compact, and only the part above Done scrolls on a low screen, so Done is always in sight
  // (client request, 31 Dec 2026: on laptops it was below the edge and the date seemed not taken).
  const panel = "z-[70] flex max-h-[var(--radix-popover-content-available-height)] flex-col gap-2 overflow-hidden rounded-2xl bg-ink p-3 text-fog shadow-[0_24px_60px_-20px_rgb(8_44_41/0.6)] motion-safe:animate-[fade-in_0.25s_var(--ease-out-expo)]";

  const scrollPart = "min-h-0 overflow-y-auto overscroll-contain [scrollbar-color:rgb(255_255_255/0.3)_transparent] [scrollbar-width:thin]";

  if (split) {
    const [dl, tl] = Array.isArray(label) ? label : [label, label];
    return (
      <>
        <Popover.Root open={open === "date"} onOpenChange={openAs("date")}>
          <Popover.Trigger className={BOX}>
            <span className={LABEL}>{dl}</span>
            <span className={VALUE}>
              {dateLabel(value.date)}
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="start" sideOffset={8} collisionPadding={12} className={panel}>
              <div className={scrollPart}>{calendar}</div>
              <div className="flex shrink-0 justify-end border-t border-white/10 pt-2">{doneButton}</div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <Popover.Root open={open === "time"} onOpenChange={openAs("time")}>
          <Popover.Trigger className={BOX}>
            <span className={LABEL}>{tl}</span>
            <span className={VALUE}>
              {timeLabel(value.time)}
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="start" sideOffset={8} collisionPadding={12} className={`${panel} w-56`}>
              <div className={scrollPart}>{times}</div>
              <div className="flex shrink-0 justify-end border-t border-white/10 pt-2">{doneButton}</div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </>
    );
  }

  return (
    <Popover.Root open={open === "both"} onOpenChange={openAs("both")}>
      <Popover.Trigger className={BOX}>
        <span className={LABEL}>{label as string}</span>
        <span className={VALUE}>
          {dateLabel(value.date)} <span className="font-sans font-normal text-moss">· {timeLabel(value.time)}</span>
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} collisionPadding={12} className={`${panel} max-w-[calc(100vw-1.5rem)]`}>
          <div className={`${scrollPart} flex flex-col gap-4 sm:flex-row`}>
            {calendar}
            <div className="flex flex-col gap-2 border-t border-white/10 pt-3 sm:w-40 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
              <span className="label text-jade">Time</span>
              {times}
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-between gap-4 border-t border-white/10 pt-2">
            <span className="text-[0.82rem] text-fog/75">
              {dateLabel(draft.date)} · {timeLabel(draft.time)}
            </span>
            {doneButton}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Times as big tap targets, grouped by part of the day. Times needing a call show a phone mark. */
function PhoneTimeGrid({ slots, value, onPick }: { slots: { time: string; soon: boolean; night: boolean }[]; value: string; onPick: (s: { time: string; soon: boolean; night: boolean }) => void }) {
  const parts = [
    { name: "Early morning", from: 0, to: 5 },
    { name: "Morning", from: 5, to: 12 },
    { name: "Afternoon", from: 12, to: 17 },
    { name: "Evening", from: 17, to: 21 },
    { name: "Night", from: 21, to: 24 },
  ]
    .map((p) => ({ ...p, items: slots.filter((s) => minutesOf(s.time) >= p.from * 60 && minutesOf(s.time) < p.to * 60) }))
    .filter((p) => p.items.length);
  return (
    <div aria-label="Pickup time" className="flex flex-col gap-4 pb-2">
      {parts.map((p) => (
        <section key={p.name} className="flex flex-col gap-2">
          <h3 className="label text-moss">{p.name}</h3>
          <ul className="grid grid-cols-3 gap-2">
            {p.items.map((s) => (
              <li key={s.time}>
                <button
                  type="button"
                  disabled={s.soon}
                  aria-pressed={s.time === value}
                  onClick={() => onPick(s)}
                  ref={(el) => {
                    if (el && s.time === value) requestAnimationFrame(() => el.scrollIntoView({ block: "center" }));
                  }}
                  className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-3 font-mono text-[0.92rem] tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-25 ${
                    s.time === value ? "border-mandarin bg-mandarin font-semibold text-ink" : s.night ? "border-ink/10 bg-fog text-moss active:bg-ink/10" : "border-ink/15 bg-fog active:bg-ink/10"
                  }`}
                >
                  {timeLabel(s.time)}
                  {s.night && !s.soon ? <PhoneIcon className="text-[0.8em]" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Choice */

/** A dropdown in the same box (our own list, not the browser's). */
export function ChoiceField({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  // Radix needs non-empty values; "" (e.g. "All locations") travels as a stand-in.
  const EMPTY = "__any";
  const id = useId();
  // Phones: Radix opens the list on a tap's click. Tapping the box while the list is open
  // first closes it (finger down, "outside" the list), then that same tap's click lands on
  // the box and reopened it at once, so the list never closed (client report, 20 Dec 2026).
  // A reopen within a moment of closing is that same tap, and is ignored.
  const [open, setOpen] = useState(false);
  const closedAt = useRef(0);
  const onOpenChange = (next: boolean) => {
    if (!next) closedAt.current = Date.now();
    else if (Date.now() - closedAt.current < 400) return;
    setOpen(next);
  };
  return (
    <Select.Root open={open} onOpenChange={onOpenChange} value={value || EMPTY} onValueChange={(v) => onChange(v === EMPTY ? "" : v)}>
      <Select.Trigger id={id} aria-label={label} className={`${BOX} cursor-pointer pr-10`}>
        <span className={LABEL}>{label}</span>
        <span className={VALUE}>
          <Select.Value />
        </span>
        <Select.Icon className="absolute right-4 bottom-4 text-moss max-sm:in-data-compact:bottom-2.5">
          <ChevronDownIcon />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={8}
          collisionPadding={12}
          className="z-[70] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[var(--radix-select-content-available-width)] overflow-hidden rounded-2xl bg-ink p-1.5 text-fog shadow-[0_24px_60px_-20px_rgb(8_44_41/0.6)] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]"
        >
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item
                key={o.value || EMPTY}
                value={o.value || EMPTY}
                className="relative flex cursor-pointer items-center justify-between gap-6 rounded-lg px-4 py-2.5 text-[0.95rem] outline-none select-none data-highlighted:bg-white/10 data-[state=checked]:text-mandarin"
              >
                <Select.ItemText>{o.label}</Select.ItemText>
                <Select.ItemIndicator>
                  <CheckIcon />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

/** The time, refreshed each minute (the server's render uses its own clock). */
const subscribeMinute = (cb: () => void) => {
  const t = window.setInterval(cb, 30_000);
  return () => window.clearInterval(t);
};
const minuteNow = () => Math.floor(clock() / 60_000) * 60_000;
/** 0 while rendering on the server and during hydration (so the HTML never carries a stale date). */
export const useNow = () => useSyncExternalStore(subscribeMinute, minuteNow, () => 0);

/** Small pin used in suggestion lists. */
function PinGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0 fill-jade">
      <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
    </svg>
  );
}

export { serviceHoursMessage };
