"use client";

/**
 * Admin → Cab fares → Terms: the common terms ("All cities") and, per city, its own text for
 * single parts (client request, 28 Dec 2026; how they combine: cab-terms.ts). One record: Save
 * keeps every city's changes at once.
 */
import { useState } from "react";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { getAt, Lines, List, LongText, Text, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { Panel } from "@/features/admin-shell/components/panel-switcher";
import { card, inputClass } from "@/features/admin-shell/components/ui";
import { issueFields, termsEditSchema } from "../../cab-fares-admin.schema";
import type { AdminFareRecord } from "../../cab-fares-admin.types";
import { TERM_GROUPS, TERM_PARTS } from "../../cab-terms";
import { recordProps } from "./record-editors";

type Data = Record<string, unknown>;
type City = { id: string; name: string };

/** From this many cities on, the search box shows. */
const SEARCH_FROM = 9;

const SECTIONS: readonly EditorSection[] = [
  { id: "notices", title: "Notices", roots: ["notices", "cities.*.notices"] },
  { id: "tabs", title: "Policy tabs", roots: ["sections", "cities.*.sections"] },
  { id: "places", title: "Drop address note", roots: ["dropNote", "cities.*.dropNote"] },
];

const ownPath = (city: City, path: Path): Path => ["cities", city.id, ...path];
const ownParts = (data: unknown, city: City) => TERM_PARTS.filter((p) => getAt(data, ownPath(city, p.path)) !== undefined);

export function TermsEditor({ initial, cities, canEdit }: { initial: AdminFareRecord<unknown>; cities: City[]; canEdit: boolean }) {
  const [cityId, setCityId] = useState<string | null>(null);
  const city = cities.find((c) => c.id === cityId) ?? null;
  const base = recordProps("terms", initial);
  return (
    <ContentEditor<Data>
      {...base}
      names={{ ...base.names, cities: "City terms", ...Object.fromEntries(TERM_GROUPS), ...Object.fromEntries(cities.map((c) => [c.id, c.name])) }}
      canEdit={canEdit}
      sections={SECTIONS}
      check={(data) => {
        const parsed = termsEditSchema.safeParse(data);
        return parsed.success ? null : issueFields(parsed.error);
      }}
    >
      {({ data }) => {
        // Each city with text of its own keeps its (hidden) fields, so the error list can jump to them.
        const scopes = [null, ...cities.filter((c) => c.id === cityId || ownParts(data, c).length)];
        const perCity = (fields: (scope: City | null) => React.ReactNode) => (
          <div className="min-w-0 sm:col-span-2">
            {scopes.map((scope) => (
              <Panel key={scope?.id ?? "all"} hidden={scope !== city} onReveal={() => setCityId(scope?.id ?? null)}>
                {fields(scope)}
              </Panel>
            ))}
          </div>
        );
        const where = city ? ` · ${city.name}` : "";
        return (
          <>
            <CityPicker cities={cities} city={city} onPick={setCityId} />

            <EditorSectionCard id="notices" title={`Notices${where}`} text="Shown on the Review booking screen.">
              {perCity((scope) => (
                <Part city={scope} path={["notices"]} label="Notices">
                  {(path, label) => <Lines path={path} label={label} rows={5} />}
                </Part>
              ))}
            </EditorSectionCard>

            <EditorSectionCard id="tabs" title={`Policy tabs${where}`} text="Each tab of “All inclusions and policies”. An empty tab is not shown. The “Free cancellation till…” line is added by itself, from the Settings tab.">
              {perCity((scope) =>
                TERM_GROUPS.map(([group, name]) => (
                  <Part key={group} city={scope} path={["sections", group]} label={name}>
                    {(path, label) => (
                      <List<[string, string]> path={path} label={label} addLabel="Add line" make={() => ["", ""]} title={(item) => item[0] || "New line"}>
                        {(p) => (
                          <>
                            <Text path={[...p, 0]} label="Heading" wide />
                            <LongText path={[...p, 1]} label="Details" rows={2} />
                          </>
                        )}
                      </List>
                    )}
                  </Part>
                )),
              )}
            </EditorSectionCard>

            <EditorSectionCard id="places" title={`Drop address note${where}`} text="Shown on hourly rentals.">
              {perCity((scope) => (
                <Part city={scope} path={["dropNote"]} label="Note about the drop address">
                  {(path, label) => <LongText path={path} label={label} rows={3} />}
                </Part>
              ))}
            </EditorSectionCard>
          </>
        );
      }}
    </ContentEditor>
  );
}

function CityPicker({ cities, city, onPick }: { cities: City[]; city: City | null; onPick: (id: string | null) => void }) {
  const { data } = useEditor();
  const [search, setSearch] = useState("");
  const word = search.trim().toLowerCase();
  const shown = cities.filter((c) => c.name.toLowerCase().includes(word));
  const own = city ? ownParts(data, city).map((p) => p.label) : [];
  const withOwn = cities.filter((c) => ownParts(data, c).length).map((c) => c.name);

  const chip = (id: string | null, name: string) => {
    const on = (city?.id ?? null) === id;
    return (
      <button
        key={id ?? "all"}
        type="button"
        aria-pressed={on}
        onClick={() => onPick(id)}
        className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[0.9rem] transition-colors ${on ? "border-river bg-river text-cloud" : "border-ink/15 bg-white text-ink hover:border-ink/35"}`}
      >
        {name}
      </button>
    );
  };

  return (
    <section aria-labelledby="terms-for" className={`${card} flex flex-col gap-4 p-5 sm:p-7`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="terms-for" className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
          Terms for
        </h2>
        {cities.length >= SEARCH_FROM ? (
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search cities" aria-label="Search cities" className={`${inputClass()} h-10! w-56! px-3!`} />
        ) : null}
      </div>
      <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
        {chip(null, "All cities")}
        {shown.map((c) => chip(c.id, c.name))}
        {shown.length || !word ? null : <p className="self-center text-[0.9rem] text-moss">No city matches “{search.trim()}”.</p>}
      </div>
      <p className="text-[0.9rem] text-moss" aria-live="polite">
        {city
          ? own.length
            ? `Trips starting in ${city.name} have their own: ${own.join(", ")}. The rest is the same as All cities.`
            : `${city.name} uses the All cities terms. Choose “Different for ${city.name}” on the parts that differ.`
          : `Used for every city, except the parts a city has its own text for. ${withOwn.length ? `Cities with their own text: ${withOwn.join(", ")}.` : cities.length ? "No city has its own text yet." : "Add cities in Cab inventory to give them their own text."}`}
      </p>
    </section>
  );
}

/**
 * One part of the terms. For All cities: its fields. For a city: "Same as All cities" (the common
 * text, to read) or "Different for <city>" (its own fields, starting as a copy of the common text).
 */
function Part({ city, path, label, children }: { city: City | null; path: Path; label: string; children: (path: Path, label: string) => React.ReactNode }) {
  const { data, set, disabled } = useEditor();
  const confirm = useConfirm();
  if (!city) return children(path, label);

  const cityPath = ownPath(city, path);
  const common = getAt(data, path);
  const own = getAt(data, cityPath);
  const different = own !== undefined;

  async function backToCommon() {
    if (JSON.stringify(own) !== JSON.stringify(common)) {
      const ok = await confirm({ title: "Use the All cities text?", text: `${city!.name}’s own “${label}” text is removed when you save.`, confirmLabel: "Use All cities text", danger: true });
      if (!ok) return;
    }
    set(cityPath, undefined);
  }

  const option = (on: boolean, text: string, pick: () => void) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={() => (on ? undefined : pick())}
      className="cursor-pointer rounded-lg px-3 py-1.5 text-[0.88rem] text-moss transition-colors hover:text-ink aria-checked:bg-river aria-checked:font-medium aria-checked:text-cloud disabled:cursor-not-allowed"
    >
      {text}
    </button>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border border-ink/10 bg-fog/30 p-4 sm:col-span-2 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-[1.02rem] font-semibold">{label}</h3>
        <div role="radiogroup" aria-label={`${label} for ${city.name}`} className="flex flex-wrap gap-1 rounded-xl border border-ink/10 bg-white p-1">
          {option(!different, "Same as All cities", () => void backToCommon())}
          {option(different, `Different for ${city.name}`, () => set(cityPath, common ?? (path[0] === "dropNote" ? "" : [])))}
        </div>
      </div>
      {different ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2">{children(cityPath, `${label} in ${city.name}`)}</div>
          {own === "" || (Array.isArray(own) && !own.length) ? <p className="text-[0.85rem] text-moss">Empty, so trips from {city.name} show none.</p> : null}
        </>
      ) : (
        <CommonText value={common} />
      )}
    </div>
  );
}

/** The All cities text, to read only. */
function CommonText({ value }: { value: unknown }) {
  const lines = typeof value === "string" ? (value ? [value] : []) : ((value ?? []) as (string | [string, string])[]);
  if (!lines.length) return <p className="text-[0.88rem] text-moss">Nothing written in All cities, so none is shown.</p>;
  return (
    <ul className="flex flex-col gap-1.5 text-[0.88rem] text-moss">
      {lines.map((line, i) => (
        <li key={i}>{typeof line === "string" ? line : <><span className="font-medium text-ink">{line[0]}</span>{line[1] ? `: ${line[1]}` : ""}</>}</li>
      ))}
    </ul>
  );
}
