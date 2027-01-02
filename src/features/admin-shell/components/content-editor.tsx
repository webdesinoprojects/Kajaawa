"use client";

/**
 * The shared frame of every content edit form (experiences, destinations, and the
 * content types that come next): the action bar (status, Unsaved changes, View on
 * site, Publish / Unpublish, Save), the section menu that follows the scroll, the
 * error list, the "Leave without saving?" popup, and the save / publish requests.
 * Each content type only supplies its sections of fields (form-kit.tsx).
 *
 * Checked in the browser with the content type's own zod schema first, so most
 * mistakes show before anything is sent. The server checks again (including links
 * to other pages), and refuses a save if someone else saved in between (`version`).
 *
 * The API is the same for every type:
 *   POST <api>            { [bodyKey]: data }             → new draft
 *   PUT  <api><id>/        { [bodyKey]: data, version }    → save
 *   PATCH <api><id>/status/ { status }                     → publish / unpublish
 *
 * `single`: an always-live record (the /cars/ page, the cab form's options, one cab
 * route): no draft, no Publish button, and it is saved with
 *   PUT <api>              { [bodyKey]: data, version }
 * where <api> is the record's own address (a new one is POSTed to <api>).
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createContext, use, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import type { ApiBody } from "@/server/utils/api-response";
import { ArrowUpRightIcon, CheckIcon } from "@/ui/icons";
import { ConfirmProvider, useConfirm } from "./confirm-dialog";
import { useFreshForm } from "./use-fresh-form";
import { EditorProvider, fieldId, getAt, setAt, type Path } from "./form-kit";
import { photoTextItem, type MissingItem } from "../good-to-add";
import { MissingButton, MissingList, type Missing } from "./still-missing";
import { useUndescribedPhotos } from "./use-undescribed-photos";
import { LivePreviewPanel, type LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { card, errorBox, primaryButton, secondaryButton, spinner, successBox } from "./ui";

const TIMEOUT_MS = 30_000;

export type PublishStatus = "published" | "draft";

/**
 * One block of the form, and the fields it holds (for error counts): top-level
 * names ("faqs"), or a deeper path ("hero.intro") for a field shown apart from its
 * parent; an error belongs to the section with the longest matching root.
 * `tab`: the tab it sits on, when the form has tabs.
 */
export type EditorSection = { id: string; title: string; roots: readonly string[]; tab?: string };

/**
 * A tab of a long form, usually one page of the website (the main page, its tours
 * page…), so the sections can follow that page from top to bottom. `href`: that
 * page's address, for "View this page".
 */
export type EditorTab = { id: string; label: string; text?: string; href?: (slug: string) => string };

type TabsCtx = { active: string; open: (tab: string) => void; hidden: (sectionId: string) => boolean; number: (sectionId: string) => number | null };
const TabsContext = createContext<TabsCtx | null>(null);

/**
 * Where staff can add their own sections between the form's (client request, 30 Dec 2026), made by
 * `makeGaps` (features/sections): what to draw after a section, and the added ones' menu entries.
 */
export type SectionGaps = {
  after: (sectionId: string) => React.ReactNode;
  sections: (own: readonly EditorSection[], data: object) => readonly EditorSection[];
  names: Record<string, string>;
  /** Their places on the page, for the live preview. */
  targets: Record<string, string>;
};
const GapsContext = createContext<SectionGaps | null>(null);

/** The open tab, and a way to open another (for "Edit this in the Tours tab" links). Null without tabs. */
export function useEditorTabs(): Pick<TabsCtx, "active" | "open"> | null {
  return use(TabsContext);
}

/** What the API sends back for one record: these fields, plus the data under `bodyKey`. */
type Saved = { id: string; slug: string; status: PublishStatus; version: string; [key: string]: unknown };

type Status =
  | { kind: "idle" }
  | { kind: "saving" | "publishing" }
  | { kind: "failed"; message: string; conflict?: boolean }
  | { kind: "saved"; message: string };

export type ContentEditorProps<T extends object> = {
  /** The key the data travels under in API bodies and replies ("experience", "destination"). */
  bodyKey: string;
  /** The API folder, ending in "/" (e.g. `${ADMIN_API}/destinations/`). */
  api: string;
  /** The admin folder for this type, ending in "/" (the new record opens at `<adminPath><id>/`). */
  adminPath: string;
  /** The public page of a record, for "View on site". null = it has no page of its own (the cab form). */
  publicPath: ((slug: string) => string) | null;
  /** A single, always-live record saved with PUT <api> (see the top of this file). */
  single?: boolean;
  /** null = adding a new record (it starts as a draft). */
  initial: { id: string; slug: string; status: PublishStatus; version: string; data: T } | null;
  blank: () => T;
  /** The browser-side check: field errors keyed by path, or null when fine. */
  check: (data: T) => Record<string, string> | null;
  /** The lighter check for saving a draft, which may have empty boxes; `check` still runs before publishing. Without it a draft is checked in full. */
  checkDraft?: (data: T) => Record<string, string> | null;
  /** Shows "Still missing" (31 Dec 2026): what `check` still asks for, and what this says is good to add. Keep it the same function between renders. */
  goodToAdd?: (data: T) => MissingItem[];
  /** Top-level fields of the data that this form doesn't edit, so their photos aren't asked about. Keep it the same list between renders. */
  notHere?: readonly string[];
  canEdit: boolean;
  /**
   * The form's sections, for the menu and the error list. A function when they follow the
   * data (the home page's rows, named by their titles as typed).
   */
  sections: readonly EditorSection[] | ((data: T) => readonly EditorSection[]);
  /** Tabs over the sections (each section names its `tab`). Without them, one long form. */
  tabs?: readonly EditorTab[];
  /** Lets staff add sections between these. */
  gaps?: SectionGaps;
  /** Words for field names in the error list ("listings" → "Tour listing"). */
  names: Record<string, string>;
  /** The page beside the form, drawn from the unsaved changes; opened with a Preview button. */
  livePreview?: LivePreviewConfig<T>;
  /** A record that stays published (the fixed company and legal pages): no pill, no Publish button. */
  fixed?: boolean;
  /**
   * Asked before unpublishing: a warning to confirm (e.g. "12 pages link to this page"),
   * or null to unpublish straight away.
   */
  beforeUnpublish?: () => Promise<{ title: string; text: string } | null>;
  /** The form's sections. `dirty`: unsaved changes; `version`: the saved record's version. */
  children: (ctx: { data: T; isNew: boolean; dirty: boolean; version: string }) => React.ReactNode;
};

export function ContentEditor<T extends object>(props: ContentEditorProps<T>) {
  const [formKey, finish] = useFreshForm();
  return (
    <ConfirmProvider>
      <Editor key={formKey} {...props} finish={finish} />
    </ConfirmProvider>
  );
}

function Editor<T extends object>({ bodyKey, api, adminPath, publicPath, single = false, initial, blank, check, checkDraft, goodToAdd, notHere, canEdit, sections: sectionList, tabs, names: ownNames, gaps, fixed = false, livePreview: ownPreview, beforeUnpublish, children, finish }: ContentEditorProps<T> & { /** The next "Add" starts empty (use-fresh-form.ts). */ finish: () => void }) {
  const router = useRouter();
  const confirm = useConfirm();
  const isNew = initial === null;
  const addLabel = single ? "Add" : "Add as draft";
  const [data, setData] = useState<T>(() => initial?.data ?? blank());
  const [saved, setSaved] = useState<T>(data);
  const [version, setVersion] = useState(initial?.version ?? "");
  const [pubStatus, setPubStatus] = useState<PublishStatus>(initial?.status ?? "draft");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [previewing, setPreviewing] = useState(false);
  const busy = status.kind === "saving" || status.kind === "publishing";
  const dirty = data !== saved;
  const ownSections = typeof sectionList === "function" ? sectionList(data) : sectionList;
  const sections = gaps ? gaps.sections(ownSections, data) : ownSections;
  const names = gaps ? { ...gaps.names, ...ownNames } : ownNames;
  const livePreview = gaps && ownPreview ? { ...ownPreview, targets: { ...ownPreview.targets, ...gaps.targets } } : ownPreview;

  // What is still missing, worked out a moment after typing so the boxes stay quick.
  const settled = useDeferredValue(data);
  const [listing, setListing] = useState(false);
  const undescribed = useUndescribedPhotos(settled, notHere, version, Boolean(goodToAdd && canEdit));
  const missing = useMemo((): Missing | null => {
    if (!goodToAdd || !canEdit) return null;
    const needed = Object.entries(check(settled) ?? {}).map(([path, message]) => ({ path, label: neededName(path, names), why: message === "Required." ? "" : message }));
    const stops = pubStatus === "draft" && checkDraft ? Object.keys(checkDraft(settled) ?? {}) : [];
    return { needed, add: [...suggested(goodToAdd, settled), ...photoTextItem(undescribed)], draftNeeds: needed.filter((m) => stops.includes(m.path)).map((m) => m.label) };
    // The checks and names are fixed for one editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, canEdit, goodToAdd, pubStatus, undescribed]);
  const missingPaths = missing ? [...missing.needed, ...missing.add].map((m) => m.path) : [];

  // Unsaved changes: links inside the site (sidebar, the list, the user menu…) ask
  // first with our own popup. Closing the tab or reloading can only use the browser's
  // own warning: browsers don't let a page show anything else at that moment.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = async (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return; // other sites, and #section links
      e.preventDefault();
      e.stopPropagation(); // keep next/link from navigating
      const leave = await confirm({
        title: "Leave without saving?",
        text: "You have changes that aren't saved. If you leave now, they're lost.",
        confirmLabel: "Leave",
        cancelLabel: "Keep editing",
        danger: true,
      });
      if (leave) {
        window.removeEventListener("beforeunload", warn);
        if (isNew) finish(); // "they're lost": the next "Add" starts empty
        router.push(url.pathname + url.search + url.hash);
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, confirm, router, isNew, finish]);

  // "?tab=tours" opens on that tab (the website's "Edit this page" button, 21 Dec 2026).
  const askedTab = useSearchParams().get("tab");
  const [tab, setTab] = useState(() => (askedTab && tabs?.some((t) => t.id === askedTab) ? askedTab : (tabs?.[0]?.id ?? "")));
  const tabOf = (sectionId: string) => sections.find((s) => s.id === sectionId)?.tab;
  const shown = tabs ? sections.filter((s) => s.tab === tab) : sections;
  const active = useActiveSection(shown.map((s) => s.id));
  const navRef = useRef<HTMLElement>(null);

  // A long section menu scrolls on its own; keep the current section in sight.
  useEffect(() => {
    const nav = navRef.current;
    const item = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < nav.scrollTop + 8) nav.scrollTop = top - 8;
    else if (bottom > nav.scrollTop + nav.clientHeight - 8) nav.scrollTop = bottom - nav.clientHeight + 8;
  }, [active, tab]);
  const openTab = (next: string) => {
    if (next === tab) return;
    setTab(next);
    window.scrollTo({ top: 0 });
  };
  const tabsCtx: TabsCtx | null = tabs
    ? {
        active: tab,
        open: openTab,
        hidden: (id) => tabOf(id) !== tab,
        number: (id) => {
          const i = shown.findIndex((s) => s.id === id);
          return i < 0 ? null : i + 1;
        },
      }
    : null;

  // `value` may be a function of the current value (see form-kit's Ctx.set).
  const set = (path: Path, value: unknown) => {
    setData((d) => setAt(d, path, typeof value === "function" ? (value as (current: unknown) => unknown)(getAt(d, path)) : value));
    const key = path.join(".");
    if (Object.keys(errors).some((k) => k === key || k.startsWith(`${key}.`))) {
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k === key || k.startsWith(`${key}.`)))));
    }
    if (status.kind === "saved" || status.kind === "failed") setStatus({ kind: "idle" });
  };

  async function send(url: string, method: string, body: unknown): Promise<ApiBody<Saved> | null> {
    try {
      const res = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const reply = (await res.json()) as ApiBody<Saved>;
      if (!reply.ok && reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      return reply;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Nothing was saved. Try again." });
      return null;
    }
  }

  async function save() {
    if (busy) return;
    const local = (pubStatus === "draft" && checkDraft ? checkDraft : check)(data);
    if (local) return showErrors(local);

    setErrors({});
    setStatus({ kind: "saving" });
    const reply = isNew
      ? await send(api, "POST", { [bodyKey]: data })
      : await send(single ? api : `${api}${initial.id}/`, "PUT", { [bodyKey]: data, version });
    if (!reply) return;
    if (!reply.ok) {
      if (reply.error.fields) return showErrors(reply.error.fields, reply.error.message);
      return setStatus({ kind: "failed", message: reply.error.message, conflict: reply.error.code === "CONFLICT" });
    }
    const result = reply.data!;
    if (isNew) {
      setSaved(data); // no warning while leaving for the new page
      finish();
      router.replace(`${adminPath}${result.id}/`);
      return;
    }
    const next = result[bodyKey] as T;
    setData(next);
    setSaved(next);
    setVersion(result.version);
    setStatus({ kind: "saved", message: single || pubStatus === "published" ? "Saved. The website shows the change now." : "Saved. It's a draft, so the website doesn't show it yet." });
    router.refresh();
  }

  async function changePublished(next: PublishStatus) {
    if (busy || isNew || dirty) return;
    // A draft can be saved half-filled, but not published.
    const unready = next === "published" ? check(data) : null;
    if (unready) return showErrors(unready, "Not ready to publish yet. Fill in these first.");
    if (next === "draft" && beforeUnpublish) {
      setStatus({ kind: "publishing" });
      const warning = await beforeUnpublish();
      setStatus({ kind: "idle" });
      if (warning && !(await confirm({ ...warning, confirmLabel: "Unpublish", cancelLabel: "Keep it published", danger: true }))) return;
    }
    setStatus({ kind: "publishing" });
    const reply = await send(`${api}${initial.id}/status/`, "PATCH", { status: next });
    if (!reply) return;
    if (!reply.ok) {
      if (reply.error.fields) return showErrors(reply.error.fields, reply.error.message);
      return setStatus({ kind: "failed", message: reply.error.message });
    }
    setPubStatus(reply.data!.status);
    setVersion(reply.data!.version);
    setStatus({ kind: "saved", message: next === "published" ? "Published. It's on the website now." : "Unpublished. Its pages now answer “not found”." });
    router.refresh();
  }

  function showErrors(found: Record<string, string>, message = "Please fix the highlighted fields.") {
    setErrors(found);
    setListing(false); // one list at a time
    setStatus({ kind: "failed", message });
  }

  const errorKeys = Object.keys(errors);
  const sectionErrors = (id: string) => errorKeys.filter((k) => sectionOf(sections, k)?.id === id).length;
  const sectionMissing = (id: string) => missingPaths.filter((p) => sectionOf(sections, p)?.id === id).length;
  const jump = (key: string) => jumpToField(key, sections, tabs ? setTab : undefined);
  // The open list would cover the field, so it closes first.
  const jumpFromList = (key: string) => {
    setListing(false);
    requestAnimationFrame(() => jump(key));
  };
  const placeOf = (path: string) => {
    const s = sectionOf(sections, path);
    return [tabs?.find((t) => t.id === s?.tab)?.label, s?.title].filter(Boolean).join(" › ");
  };
  const tabErrors = (id: string) => sections.filter((s) => s.tab === id).reduce((n, s) => n + sectionErrors(s.id), 0);
  const currentTab = tabs?.find((t) => t.id === tab);

  return (
    <EditorProvider value={{ data, set, errors, disabled: !canEdit || busy }}>
      {/* Action bar: stays under the admin header while scrolling. */}
      <div className="sticky top-16 z-20 -mx-4 mb-6 border-b border-ink/10 bg-cloud/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 lg:previewing:-mx-6 lg:previewing:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2">
          {single || fixed ? null : <PublishStatusPill status={pubStatus} />}
          {dirty && canEdit ? <span className="text-[0.88rem] font-medium text-river">Unsaved changes</span> : null}
          {missing ? <MissingButton count={missingPaths.length} open={listing} onToggle={() => setListing((on) => !on)} /> : null}
          {!canEdit ? <span className="text-[0.88rem] text-moss">View only. Ask an admin if this needs changing.</span> : null}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!isNew && publicPath && (single || pubStatus === "published") ? (
              // The open tab's own page when it has one (Tours tab → the Tours page), else the record's page.
              <a href={(currentTab?.href ?? publicPath)(initial.slug)} target="_blank" rel="noopener noreferrer" className={`${secondaryButton} h-10 px-4 text-[0.9rem] lg:previewing:hidden`}>
                View on site <ArrowUpRightIcon />
              </a>
            ) : null}
            {livePreview ? (
              <button type="button" aria-pressed={previewing} onClick={() => setPreviewing((on) => !on)} className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}>
                {previewing ? "Close preview" : "Preview"}
              </button>
            ) : null}
            {canEdit && !isNew && !single && !fixed ? (
              <button
                type="button"
                disabled={busy || dirty}
                title={dirty ? "Save your changes first" : undefined}
                onClick={() => changePublished(pubStatus === "published" ? "draft" : "published")}
                className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}
              >
                {status.kind === "publishing" ? <span aria-hidden="true" className={spinner} /> : null}
                {pubStatus === "published" ? "Unpublish" : "Publish"}
              </button>
            ) : null}
            {canEdit ? (
              <button type="button" onClick={save} disabled={busy || (!dirty && !isNew)} className={`${primaryButton} h-10 px-5`}>
                {status.kind === "saving" ? <span aria-hidden="true" className={spinner} /> : null}
                {status.kind === "saving" ? "Saving…" : isNew ? addLabel : "Save"}
              </button>
            ) : null}
          </div>
        </div>
        {missing && missingPaths.length && listing ? (
          <div className="mx-auto max-w-6xl">
            <MissingList missing={missing} published={single || fixed || pubStatus === "published"} where={placeOf} onJump={jumpFromList} />
          </div>
        ) : null}
        <div role="status" aria-live="polite" className="mx-auto max-w-6xl empty:hidden">
          {status.kind === "failed" ? (
            <div className={`${errorBox} mt-3`}>
              <p>{status.message}</p>
              {status.conflict ? (
                <button type="button" className="mt-2 font-semibold underline" onClick={() => window.location.reload()}>
                  Reload (your unsaved changes will be lost)
                </button>
              ) : null}
              {errorKeys.length ? <ErrorSummary errors={errors} names={names} onJump={jump} /> : null}
            </div>
          ) : null}
          {status.kind === "saved" ? (
            <p className={`${successBox} mt-3 flex items-center gap-2`}>
              <CheckIcon className="shrink-0" />
              {status.message}
            </p>
          ) : null}
        </div>
      </div>

      {tabs ? (
        <div className="mx-auto mb-6 max-w-6xl">
          <div role="tablist" aria-label="Parts of the form" className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto border-b border-ink/10 px-1">
            {tabs.map((t) => {
              const n = tabErrors(t.id);
              const on = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => openTab(t.id)}
                  className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-[0.95rem] whitespace-nowrap transition-colors ${
                    on ? "border-mandarin font-semibold text-ink" : "border-transparent text-moss hover:text-ink"
                  }`}
                >
                  {t.label}
                  {n ? <span className="rounded-full bg-alert/10 px-1.5 text-[0.75rem] font-medium text-alert">{n}</span> : null}
                </button>
              );
            })}
          </div>
          {currentTab?.text || (currentTab?.href && !isNew && (single || pubStatus === "published")) ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {currentTab.text ? <p className="max-w-[70ch] text-[0.9rem] text-moss">{currentTab.text}</p> : <span />}
              {currentTab.href && !isNew && (single || pubStatus === "published") ? (
                <a href={currentTab.href(initial.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[0.9rem] font-medium text-river underline underline-offset-4">
                  View this page <ArrowUpRightIcon />
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mx-auto grid max-w-6xl items-start gap-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:previewing:grid-cols-1">
        <nav
          ref={navRef}
          aria-label="Form sections"
          className="hidden overscroll-contain lg:previewing:hidden lg:sticky lg:top-36 lg:block lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto lg:pr-1 lg:pb-4"
        >
          {currentTab ? <p className="px-3 pb-2 text-[0.8rem] font-medium text-moss">{currentTab.label}</p> : null}
          <ul className="flex flex-col gap-0.5 text-[0.92rem]">
            {shown.map((s, i) => {
              const n = sectionErrors(s.id);
              const empty = n ? 0 : sectionMissing(s.id);
              return (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    aria-current={active === s.id ? "true" : undefined}
                    className={`relative flex items-center justify-between gap-2 rounded-lg px-3 py-2 transition-colors ${
                      active === s.id
                        ? "bg-white font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-mandarin"
                        : "text-moss hover:bg-ink/5 hover:text-ink"
                    }`}
                  >
                    <span>
                      {tabs ? <span className="mr-2 font-mono text-[0.75rem] text-moss tabular-nums">{i + 1}</span> : null}
                      {s.title}
                    </span>
                    {n ? <span className="rounded-full bg-alert/10 px-1.5 text-[0.75rem] font-medium text-alert">{n}</span> : null}
                    {empty ? (
                      <span className="rounded-full bg-ink/[0.07] px-1.5 text-[0.75rem] font-medium text-moss">
                        {empty}
                        <span className="sr-only"> still missing</span>
                      </span>
                    ) : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          <TabsContext value={tabsCtx}>
            <GapsContext value={gaps ?? null}>{children({ data, isNew, dirty, version })}</GapsContext>
          </TabsContext>

          {isNew && canEdit ? (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={save} disabled={busy} className={primaryButton}>
                {status.kind === "saving" ? <span aria-hidden="true" className={spinner} /> : null}
                {addLabel}
              </button>
              <Link href={adminPath} className={secondaryButton}>
                Cancel
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      {livePreview && previewing ? (
        <LivePreviewPanel config={livePreview} data={data} check={check} nameOf={(key) => readablePath(key, names)} section={active} tab={tab} onClose={() => setPreviewing(false)} />
      ) : null}
    </EditorProvider>
  );
}

/** Published / Draft, with a coloured dot. */
export function PublishStatusPill({ status }: { status: PublishStatus }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[0.85rem] whitespace-nowrap ${status === "published" ? "font-medium text-ink" : "text-moss"}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${status === "published" ? "bg-mandarin shadow-[0_0_0_3px_rgb(11_160_85/0.18)]" : "bg-moss/40"}`} />
      {status === "published" ? "Published" : "Draft"}
    </span>
  );
}

/** Whether a section is on a tab that isn't open, for things drawn between sections. */
export function useOnOtherTab(id: string | undefined): boolean {
  const tabs = use(TabsContext);
  return Boolean(id && tabs?.hidden(id));
}

/** One card of the form, with a heading; fields go in a two-column grid. After it, the gap for added sections, if the form has one there. */
export function EditorSectionCard({ id, title, text, children }: { id: string; title: string; text?: React.ReactNode; children?: React.ReactNode }) {
  const tabs = use(TabsContext);
  const number = tabs?.number(id);
  const gap = use(GapsContext)?.after(id);
  // Sections on other tabs stay in the page (hidden), so what was typed in them is kept.
  return (
    <>
    <section id={id} hidden={tabs?.hidden(id)} aria-labelledby={`${id}-title`} className={`${card} scroll-mt-40 p-5 sm:p-7`}>
      <h2 id={`${id}-title`} className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
        {number ? <span className="mr-2.5 font-mono text-[0.85rem] font-normal text-moss tabular-nums">{number}</span> : null}
        {title}
      </h2>
      {text ? <div className="mt-1 text-[0.9rem] text-moss">{text}</div> : null}
      {children ? <div className="mt-6 grid gap-5 sm:grid-cols-2">{children}</div> : null}
    </section>
    {gap}
    </>
  );
}

/** A small framed part inside a section ("Best time to visit"), with its own heading. */
export function EditorSubsection({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5 rounded-xl border border-ink/10 bg-fog/30 p-4 sm:col-span-2 sm:p-5">
      <div>
        <h3 className="font-display text-[1.02rem] font-semibold">{title}</h3>
        {text ? <p className="mt-0.5 text-[0.86rem] text-moss">{text}</p> : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </div>
  );
}

/**
 * Which section the editor is showing: the last one whose top has passed under the
 * sticky bars, or the last section once the page is scrolled to the bottom
 * (short sections at the end never reach the top).
 */
function useActiveSection(ids: string[]): string {
  const [active, setActive] = useState(ids[0]!);
  const key = ids.join(",");
  useEffect(() => {
    const list = key.split(",");
    const OFFSET = 170; // admin header + action bar, plus a little
    let frame = 0;
    const update = () => {
      frame = 0;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = list[0]!;
      if (atBottom) current = list[list.length - 1]!;
      else {
        for (const id of list) {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top - OFFSET <= 0) current = id;
        }
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [key]);
  return active;
}

/* ----------------------------------------------------------- Error summary */

/**
 * Sent (bubbling) from a field the error list jumps to when it sits in a hidden panel, so a
 * panel switcher (e.g. the tour editor's package buttons) can show the panel holding it.
 */
export const EDITOR_REVEAL = "editor-reveal";

/**
 * The section an error key ("hero.intro.2") belongs to: the one with the longest root it starts
 * with. A root's "*" stands for any one part ("packages.*.itinerary": any package's day plan).
 */
function sectionOf(sections: readonly EditorSection[], key: string): EditorSection | undefined {
  const parts = key.split(".");
  let best: EditorSection | undefined;
  let length = -1;
  for (const s of sections) {
    for (const root of s.roots) {
      const rootParts = root.split(".");
      const matches = rootParts.length <= parts.length && rootParts.every((r, i) => r === "*" || r === parts[i]);
      if (matches && rootParts.length > length) {
        best = s;
        length = rootParts.length;
      }
    }
  }
  return best;
}

/** Field names every content type shares. Each type adds its own. */
const COMMON_NAMES: Record<string, string> = {
  title: "Title", slug: "Address", seo: "Search engines", name: "Name", href: "Link", label: "Label", summary: "Summary",
  src: "Photo address", alt: "Description", text: "Text", image: "Photo", images: "Photo", date: "Date", rating: "Rating",
  reviews: "Review", faqs: "FAQ", question: "Question", answer: "Answer", tagGroups: "Link block", links: "Link",
};

/** "packages.0.priceOptions.1.price" → "Package 1 › Price 2 › Price". */
function readablePath(key: string, names: Record<string, string>): string {
  const parts: string[] = [];
  for (const seg of key.split(".")) {
    if (/^\d+$/.test(seg) && parts.length) parts[parts.length - 1] += ` ${Number(seg) + 1}`;
    else parts.push(names[seg] ?? COMMON_NAMES[seg] ?? seg);
  }
  return parts.join(" › ");
}

/** A needed field's name in "Still missing", where the form's own words would be unclear there. */
function neededName(path: string, names: Record<string, string>): string {
  if (path === "seo.title") return "Google title";
  if (path === "seo.description") return "Google description";
  // "Photo 1 › Photo address" → "Photo 1"
  return readablePath(path.replace(/\.src$/, ""), names);
}

/** A record changed by hand in the database may not have the expected shape: then there are no hints, but the form still opens. */
function suggested<T>(goodToAdd: (data: T) => MissingItem[], data: T): MissingItem[] {
  try {
    return goodToAdd(data);
  } catch {
    return [];
  }
}

/** Scrolls to a field and focuses it, opening its tab and any closed item it sits in. */
function jumpToField(key: string, sections: readonly EditorSection[], openTab?: (tab: string) => void) {
  const segments = key.split(".");
  const reveal = (segments: string[]) => {
    // The field itself, or the nearest list or section that has an id.
    let el: HTMLElement | null = null;
    for (let n = segments.length; n > 0 && !el; n--) el = document.getElementById(fieldId(segments.slice(0, n)));
    el ??= document.getElementById(sectionOf(sections, segments.join("."))?.id ?? sections[0]?.id ?? "");
    if (!el) return;
    for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) d.open = true;
    // A field in a hidden panel (a package switcher's other package) asks it to show itself.
    const target = el;
    const hidden = Boolean(target.closest("[hidden]"));
    if (hidden) target.dispatchEvent(new CustomEvent(EDITOR_REVEAL, { bubbles: true }));
    const go = () => {
      target.scrollIntoView({ block: "center", behavior: "smooth" });
      // A list or a whole section can't take the focus by itself.
      if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    };
    if (hidden) requestAnimationFrame(() => requestAnimationFrame(go));
    else go();
  };
  // On a form with tabs, open the field's tab first, then find it once it shows.
  const tab = sectionOf(sections, key)?.tab;
  if (openTab && tab) {
    openTab(tab);
    requestAnimationFrame(() => requestAnimationFrame(() => reveal(segments)));
  } else reveal(segments);
}

/** The first problems, each a button that jumps to its field. */
function ErrorSummary({ errors, names, onJump }: { errors: Record<string, string>; names: Record<string, string>; onJump: (key: string) => void }) {
  const entries = Object.entries(errors);
  return (
    <ul className="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto text-[0.88rem]">
      {entries.slice(0, 12).map(([key, message]) => (
        <li key={key}>
          <button type="button" onClick={() => onJump(key)} className="text-left underline decoration-alert/40 underline-offset-2 hover:decoration-alert">
            {readablePath(key, names)}: {message}
          </button>
        </li>
      ))}
      {entries.length > 12 ? <li>…and {entries.length - 12} more.</li> : null}
    </ul>
  );
}
