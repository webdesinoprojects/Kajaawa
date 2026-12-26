"use client";

/**
 * A route's round-trip prices by trip length (client request, 25 Dec 2026): coming back the same day,
 * which always has its own price (26 Dec 2026), and the day each longer group starts from, then each cab's price per day in every group. The last group always means "and
 * onwards". Saved as `roundDays` on the route and `perDay` on each fare, in the same order.
 */
import { fieldId, getAt, useEditor } from "@/features/admin-shell/components/form-kit";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { formatInr } from "@/features/experiences/format";
import { groupLabel, MAX_DAY_GROUPS, priceDips } from "../../round-days";
import type { CabOption } from "./cab-grid";

type Row = { vehicle: string; perDay?: (number | null)[] } & Record<string, unknown>;
/** Groups a route starts with when this way is picked; staff change them. */
export const FIRST_GROUPS = [1, 2, 4, 10];

const toNumber = (raw: string) => (raw.trim() === "" ? null : Number(raw));
const shown = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? "" : String(v));

export function RoundDaysFields({ cabs }: { cabs: readonly CabOption[] }) {
  const { data, set, errors, disabled } = useEditor();
  const starts = (getAt(data, ["roundDays"]) as (number | null)[] | undefined) ?? [];
  const rows = (getAt(data, ["fares"]) as Row[] | undefined) ?? [];
  const rising = starts.every((d, i) => typeof d === "number" && Number.isInteger(d) && (i === 0 ? d === 1 : d > (starts[i - 1] ?? 0)));
  const label = (i: number) => (rising ? groupLabel(starts as number[], i) : `From day ${shown(starts[i]) || "?"}`);

  /** Changes every cab's prices the same way (a group added or removed). */
  const eachRow = (change: (perDay: (number | null)[]) => (number | null)[]) =>
    set(["fares"], (now: unknown) => ((now as Row[] | undefined) ?? []).map((r) => (r.perDay ? { ...r, perDay: change(r.perDay) } : r)));

  const setPrice = (cab: string, i: number, value: number | null) =>
    set(["fares"], (now: unknown) =>
      ((now as Row[] | undefined) ?? []).map((r) => {
        if (r.vehicle !== cab) return r;
        const perDay = starts.map((_, j) => (j === i ? value : (r.perDay?.[j] ?? null)));
        const next: Row = { ...r, perDay };
        // A row emptied again is as if never filled: the cab does no round trips.
        if (perDay.every((p) => p === null)) delete next.perDay;
        return next;
      }),
    );

  const add = () => set(["roundDays"], [...starts, (starts.at(-1) || 0) + 1]);
  const remove = (i: number) => {
    set(["roundDays"], starts.filter((_, j) => j !== i));
    eachRow((p) => p.filter((_, j) => j !== i));
  };

  const problems = [
    ...(errors.roundDays ? [errors.roundDays] : []),
    ...starts.flatMap((_, i) => (errors[`roundDays.${i}`] ? [`Group ${i + 1}: ${errors[`roundDays.${i}`]}`] : [])),
    ...cabs.flatMap((cab) => {
      const at = rows.findIndex((r) => r.vehicle === cab.key);
      if (at < 0) return [];
      return [...(errors[`fares.${at}.perDay`] ? [`${cab.name}: ${errors[`fares.${at}.perDay`]}`] : []), ...starts.flatMap((_, i) => (errors[`fares.${at}.perDay.${i}`] ? [`${cab.name}, ${label(i)}: ${errors[`fares.${at}.perDay.${i}`]}`] : []))];
    }),
  ];
  const dips = rising ? cabs.flatMap((cab) => priceDips(starts as number[], rows.find((r) => r.vehicle === cab.key)?.perDay ?? []).map((d) => ({ cab: cab.name, ...d }))) : [];

  return (
    <fieldset id={fieldId(["roundDays"])} tabIndex={-1} className="flex min-w-0 flex-col gap-4 sm:col-span-2">
      <legend className="text-[0.9rem] font-medium">Round trip: price per day by trip length</legend>
      <p className="text-[0.82rem] text-moss">
        “Same day” is for going and coming back on one date. For longer trips, type the day each group starts from; the last one covers that many days and onwards. Then each cab&apos;s full price for one day. The customer pays days × price. Days are calendar days: 27 to 30 December is 4.
      </p>
      {problems.length ? (
        <ul className="text-[0.85rem] text-alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}

      <ol className="flex flex-wrap items-start gap-2">
        {starts.map((d, i) => (
          <li key={i} className={`flex flex-col gap-1.5 rounded-xl border bg-fog/40 p-3 ${errors[`roundDays.${i}`] ? "border-alert/50" : "border-ink/10"}`}>
            {i === 0 ? (
              <span className="flex h-full max-w-36 flex-col justify-between gap-1.5">
                <span className="text-[0.8rem] text-moss">Go and come back on one date</span>
                <span className="text-[0.82rem] font-medium">Same day</span>
              </span>
            ) : (
              <>
                <label htmlFor={fieldId(["roundDays", i])} className="text-[0.8rem] text-moss">
                  Starts from day
                </label>
                <span className="flex items-center gap-1.5">
                  <input
                    id={fieldId(["roundDays", i])}
                    inputMode="numeric"
                    value={shown(d)}
                    disabled={disabled}
                    readOnly={i === 1}
                    onChange={(e) => set(["roundDays", i], toNumber(e.target.value))}
                    className={`${inputClass(Boolean(errors[`roundDays.${i}`]))} h-10! w-20! px-3! tabular-nums ${i === 1 ? "bg-ink/5! text-moss" : ""}`}
                  />
                  {i > 1 && !disabled ? (
                    <button type="button" onClick={() => remove(i)} aria-label={`Remove the group from day ${shown(d)}`} className="cursor-pointer rounded-lg px-2 py-1.5 text-[0.82rem] text-alert hover:bg-alert/5">
                      Remove
                    </button>
                  ) : null}
                </span>
                <span className="text-[0.82rem] font-medium">{label(i)}</span>
              </>
            )}
          </li>
        ))}
        {starts.length < MAX_DAY_GROUPS && !disabled ? (
          <li className="self-center">
            <button type="button" onClick={add} className={`${secondaryButton} h-10! px-4! text-[0.9rem]`}>
              Add day group
            </button>
          </li>
        ) : null}
      </ol>

      <div className="overflow-x-auto rounded-xl border border-ink/12">
        <table className="w-full border-collapse text-left">
          <thead className="bg-fog/60 text-[0.82rem] text-moss">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Price per day (₹)</th>
              {starts.map((_, i) => (
                <th key={i} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">{label(i)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {cabs.map((cab) => {
              const at = rows.findIndex((r) => r.vehicle === cab.key);
              return (
                <tr key={cab.key}>
                  <th scope="row" className="px-3 py-2 text-[0.92rem] font-medium">{cab.name}</th>
                  {starts.map((_, i) => (
                    <td key={i} className="w-px px-3 py-2">
                      <input
                        inputMode="numeric"
                        aria-label={`${cab.name}: price per day, ${label(i)}`}
                        aria-invalid={Boolean(errors[`fares.${at}.perDay.${i}`]) || undefined}
                        value={shown(rows[at]?.perDay?.[i])}
                        disabled={disabled}
                        onChange={(e) => setPrice(cab.key, i, toNumber(e.target.value.replace(/[^\d]/g, "")))}
                        className={`${inputClass(Boolean(errors[`fares.${at}.perDay.${i}`]))} h-10! w-24! px-3! tabular-nums`}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[0.82rem] text-moss">Leave a cab&apos;s whole row empty if it doesn&apos;t do round trips. Only cabs with a one-way price are listed.</p>
      {dips.length ? (
        <div role="status" className="rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.88rem]">
          <p className="font-semibold">Check these totals</p>
          <ul className="mt-1 text-moss">
            {dips.map((d) => (
              <li key={`${d.cab}-${d.days}`}>
                {d.cab}: {d.days} days cost {formatInr(d.total)}, less than {d.days === 2 ? "coming back the same day" : `${d.days - 1} days`} ({formatInr(d.shorter)}).
              </li>
            ))}
          </ul>
          <p className="mt-1 text-moss">You can still save this if it is what you want.</p>
        </div>
      ) : null}
    </fieldset>
  );
}
