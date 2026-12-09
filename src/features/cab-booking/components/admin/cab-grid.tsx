"use client";

/**
 * A price table: one row per cab type, one box per column. A row with every box empty
 * means the cab isn't offered, and isn't saved. Used for route, airport and hourly
 * fares, package prices and service area cab counts.
 */
import { useState } from "react";
import { fieldId, getAt, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass } from "@/features/admin-shell/components/ui";

export type CabOption = { key: string; name: string; active: boolean };
export type Column = { name: string; label: string; money?: boolean };
type FareRow = { vehicle: string } & Record<string, unknown>;

export function CabGrid({ path, cabs, columns, label, hint }: { path: Path; cabs: readonly CabOption[]; columns: readonly Column[]; label: string; hint?: string }) {
  const { data, set, errors, disabled } = useEditor();
  const rows = (getAt(data, path) as FareRow[] | undefined) ?? [];
  const key = path.join(".");

  const change = (cab: string, column: string, value: number | undefined) =>
    set(path, (current: unknown) => {
      const list = [...((current as FareRow[] | undefined) ?? [])];
      const at = list.findIndex((r) => r.vehicle === cab);
      const next: FareRow = { ...(at < 0 ? { vehicle: cab } : list[at]!), [column]: value };
      if (value === undefined) delete next[column];
      const empty = columns.every((c) => next[c.name] === undefined || next[c.name] === null);
      if (empty) return list.filter((r) => r.vehicle !== cab);
      if (at < 0) list.push(next);
      else list[at] = next;
      return list;
    });

  // Errors are keyed by the row's place in the saved list ("fares.2.oneWay").
  const problems = cabs.flatMap((cab) => {
    const i = rows.findIndex((r) => r.vehicle === cab.key);
    if (i < 0) return [];
    return Object.entries(errors)
      .filter(([k]) => k === `${key}.${i}` || k.startsWith(`${key}.${i}.`))
      .map(([k, message]) => {
        const column = columns.find((c) => k.endsWith(`.${c.name}`))?.label;
        return `${cab.name}${column ? ` · ${column}` : ""}: ${message}`;
      });
  });
  const listError = errors[key];

  return (
    <fieldset id={fieldId(path)} tabIndex={-1} className="min-w-0 sm:col-span-2">
      <legend className="text-[0.9rem] font-medium">{label}</legend>
      {hint ? <p className="mt-0.5 text-[0.82rem] text-moss">{hint}</p> : null}
      {listError || problems.length ? (
        <ul className="mt-2 text-[0.85rem] text-alert">
          {[...(listError ? [listError] : []), ...problems].map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3 overflow-x-auto rounded-xl border border-ink/12">
        <table className="w-full min-w-max border-collapse text-left">
          <thead className="bg-fog/60 text-[0.82rem] text-moss">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Cab type
              </th>
              {columns.map((c) => (
                <th key={c.name} scope="col" className="px-3 py-2 font-medium">
                  {c.label}
                  {c.money ? " (₹)" : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {cabs.map((cab) => {
              const i = rows.findIndex((r) => r.vehicle === cab.key);
              return (
                <tr key={cab.key}>
                  <th scope="row" className="px-3 py-2 text-[0.92rem] font-medium">
                    {cab.name}
                    {cab.active ? null : <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] font-normal text-moss">Hidden</span>}
                  </th>
                  {columns.map((c) => (
                    <td key={c.name} className="px-3 py-2">
                      <Cell
                        label={`${cab.name}: ${c.label}`}
                        value={i < 0 ? undefined : (rows[i]![c.name] as number | null | undefined)}
                        invalid={i >= 0 && Boolean(errors[`${key}.${i}.${c.name}`])}
                        disabled={disabled}
                        onChange={(v) => change(cab.key, c.name, v)}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}

/** What was typed is kept while it isn't a number yet; saving then says so. */
function Cell({ label, value, invalid, disabled, onChange }: { label: string; value: number | null | undefined; invalid: boolean; disabled: boolean; onChange: (v: number | undefined) => void }) {
  const [draft, setDraft] = useState("");
  const shown = value === undefined || value === null ? "" : Number.isNaN(value) ? draft : String(value);
  return (
    <input
      aria-label={label}
      aria-invalid={invalid}
      inputMode="numeric"
      value={shown}
      disabled={disabled}
      onChange={(e) => {
        const raw = e.target.value.trim();
        setDraft(raw);
        onChange(raw === "" ? undefined : Number(raw));
      }}
      className={`${inputClass(invalid)} h-10! w-28! px-3! tabular-nums`}
    />
  );
}
