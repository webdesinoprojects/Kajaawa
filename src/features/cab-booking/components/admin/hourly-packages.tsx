"use client";

/**
 * A city's hourly packages in one table (client request, 26 Dec 2026): a column per package with
 * its hours and km on top, a row per cab type. A cab left empty isn't offered in that package.
 */
import { ADMIN_PATHS } from "@/config/admin";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { fieldId, getAt, useEditor } from "@/features/admin-shell/components/form-kit";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { PlusIcon } from "@/ui/icons";
import { MAX_HOURLY_PACKAGES } from "../../cab-fares-admin.schema";
import type { CabOption } from "./cab-grid";

type Fare = { vehicle: string; fare: number };
type Package = { key?: string; hours: number | null; km: number | null; fares: Fare[] };

const toNumber = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return digits ? Number(digits) : null;
};
const shown = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const nameOf = (p: Package, i: number) => (p.hours !== null && p.km !== null ? `${p.hours} hrs / ${p.km} km` : `Package ${i + 1}`);

export function HourlyPackages({ cabs }: { cabs: readonly CabOption[] }) {
  const { data, set, errors, disabled } = useEditor();
  const confirm = useConfirm();
  const packages = (getAt(data, ["packages"]) as Package[] | undefined) ?? [];
  const list = errors.packages;

  const add = () => {
    set(["packages"], [...packages, { hours: null, km: null, fares: [] }]);
    // The new column's first box, once it is on the page.
    requestAnimationFrame(() => document.getElementById(fieldId(["packages", packages.length, "hours"]))?.focus());
  };
  const remove = async (i: number) => {
    const p = packages[i]!;
    if (p.fares.length && !(await confirm({ title: `Remove ${nameOf(p, i)}?`, text: "Its prices go with it. The website changes when you save.", confirmLabel: "Remove", cancelLabel: "Keep it", danger: true }))) return;
    set(["packages"], (now: unknown) => (now as Package[]).filter((_, j) => j !== i));
  };
  const setFare = (i: number, vehicle: string, fare: number | null) =>
    set(["packages", i, "fares"], (now: unknown) => {
      const fares = (now as Fare[] | undefined) ?? [];
      if (fare === null) return fares.filter((f) => f.vehicle !== vehicle);
      return fares.some((f) => f.vehicle === vehicle) ? fares.map((f) => (f.vehicle === vehicle ? { ...f, fare } : f)) : [...fares, { vehicle, fare }];
    });

  // Every message about one package, under the package's own name.
  const problems = packages.flatMap((p, i) =>
    Object.entries(errors)
      .filter(([k]) => k.startsWith(`packages.${i}.`))
      .map(([k, message]) => {
        const [, , field, at] = k.split(".");
        const cab = field === "fares" && at !== undefined ? cabs.find((c) => c.key === p.fares[Number(at)]?.vehicle)?.name : undefined;
        const what = field === "hours" ? "Hours" : field === "km" ? "Km" : cab;
        return { id: k, text: `${nameOf(p, i)}${what ? `, ${what}` : ""}: ${message}` };
      }),
  );

  if (!cabs.length) {
    return (
      <p className="text-[0.9rem] text-moss sm:col-span-2">
        No cab types yet.{" "}
        <a href={`${ADMIN_PATHS.cabFares}vehicles/new/`} target="_blank" rel="noopener" className="text-river underline underline-offset-4">
          Add a cab type (opens a new tab)
        </a>
        , then reload this page.
      </p>
    );
  }

  return (
    <div id={fieldId(["packages"])} tabIndex={-1} className="flex min-w-0 flex-col items-start gap-4 sm:col-span-2">
      {list || problems.length ? (
        <ul className="text-[0.85rem] text-alert">
          {list ? <li>{list}</li> : null}
          {problems.map((p) => (
            <li key={p.id}>{p.text}</li>
          ))}
        </ul>
      ) : null}

      {packages.length ? (
        <div className="max-w-full overflow-x-auto rounded-xl border border-ink/12">
          <table className="border-collapse text-left">
            <thead>
              <tr className="align-bottom">
                <th scope="col" className="sticky left-0 z-10 min-w-32 bg-fog px-3 py-3 text-[0.82rem] font-medium text-moss sm:min-w-44">
                  Cab type
                </th>
                {packages.map((p, i) => (
                  <th key={i} scope="col" aria-label={nameOf(p, i)} className="border-l border-ink/10 bg-fog px-3 py-3 font-normal">
                    <span className="flex items-end gap-2">
                      {(["hours", "km"] as const).map((name) => (
                        <label key={name} className="flex flex-col gap-1 text-[0.8rem] text-moss">
                          {name === "hours" ? "Hours" : "Km"}
                          <input
                            id={fieldId(["packages", i, name])}
                            aria-label={`Package ${i + 1}: ${name === "hours" ? "hours" : "km included"}`}
                            aria-invalid={Boolean(errors[`packages.${i}.${name}`]) || undefined}
                            inputMode="numeric"
                            value={shown(p[name])}
                            disabled={disabled}
                            onChange={(e) => set(["packages", i, name], toNumber(e.target.value))}
                            className={`${inputClass(Boolean(errors[`packages.${i}.${name}`]))} h-10! w-18! px-3! tabular-nums`}
                          />
                        </label>
                      ))}
                    </span>
                    {disabled ? null : (
                      <button type="button" onClick={() => remove(i)} aria-label={`Remove ${nameOf(p, i)}`} className="mt-2 cursor-pointer rounded text-[0.82rem] text-alert underline-offset-4 hover:underline">
                        Remove
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10 border-t border-ink/10">
              {cabs.map((cab) => (
                <tr key={cab.key}>
                  <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-2 text-[0.92rem] font-medium">
                    {cab.name}
                    {cab.active ? null : <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] font-normal text-moss">Hidden</span>}
                  </th>
                  {packages.map((p, i) => {
                    const at = p.fares.findIndex((f) => f.vehicle === cab.key);
                    const wrong = at >= 0 && Boolean(errors[`packages.${i}.fares.${at}.fare`]);
                    return (
                      <td key={i} className="border-l border-ink/10 px-3 py-2">
                        <span className="flex items-center gap-1.5">
                          <span aria-hidden="true" className="text-[0.85rem] text-moss">₹</span>
                          <input
                            id={at >= 0 ? fieldId(["packages", i, "fares", at, "fare"]) : undefined}
                            aria-label={`${cab.name}: price for ${nameOf(p, i)}`}
                            aria-invalid={wrong || undefined}
                            inputMode="numeric"
                            value={shown(p.fares[at]?.fare)}
                            disabled={disabled}
                            onChange={(e) => setFare(i, cab.key, toNumber(e.target.value))}
                            className={`${inputClass(wrong)} h-10! w-28! px-3! tabular-nums`}
                          />
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {!disabled && packages.length < MAX_HOURLY_PACKAGES ? (
        <button type="button" onClick={add} className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}>
          <PlusIcon /> Add package
        </button>
      ) : null}
    </div>
  );
}
