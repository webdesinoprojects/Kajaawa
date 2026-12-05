"use client";

/**
 * The experience edit form: every part of an experience page, in sections, with
 * one Save for all of it. Used to add a new experience (it starts as a draft) and
 * to edit one. People with view access only see it read-only.
 *
 * Checked in the browser with the same zod schema as the server, so most mistakes
 * show before anything is sent. The server checks again, and refuses a save if
 * someone else saved in between (the `version`).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { experienceSchema, FACT_ICONS, type Experience } from "@/content/experiences/schema";
import {
  EditorProvider,
  fieldId,
  ImageFields,
  Lines,
  List,
  LongText,
  NumberField,
  Optional,
  Row,
  Select,
  setAt,
  Text,
  Toggle,
  type Path,
} from "@/features/admin-shell/components/form-kit";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { card, errorBox, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import { ArrowUpRightIcon, CheckIcon } from "@/ui/icons";
import { issueFields, type AdminExperienceStatus } from "../../experiences-admin.schema";
import type { AdminExperience } from "../../experiences-admin.types";
import { ExperienceStatusPill } from "../experience-status-pill";
import { blankExperience, newDay, newHotel, newImage, newPackage, newPriceOption, newReview, newStop } from "./blanks";
import { ADMIN_API } from "@/config/admin";

const TIMEOUT_MS = 30_000;

type Status =
  | { kind: "idle" }
  | { kind: "saving" | "publishing" }
  | { kind: "failed"; message: string; conflict?: boolean }
  | { kind: "saved"; message: string };

const SECTIONS = [
  { id: "basics", title: "Basics", roots: ["title", "slug", "location", "duration", "badge", "categories", "summary"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "photos", title: "Photos", roots: ["gallery"] },
  { id: "facts", title: "Key facts", roots: ["facts"] },
  { id: "overview", title: "Overview", roots: ["highlights", "description"] },
  { id: "included", title: "What’s included", roots: ["includes", "excludes", "notSuitableFor"] },
  { id: "know", title: "Good to know", roots: ["importantInfo", "meetingPoint"] },
  { id: "packages", title: "Packages and prices", roots: ["packages"] },
  { id: "reviews", title: "Rating and reviews", roots: ["rating", "reviews"] },
  { id: "faqs", title: "FAQs", roots: ["faqs"] },
  { id: "links", title: "Related and links", roots: ["related", "tagGroups"] },
] as const;

const FACT_ICON_LABELS: Record<(typeof FACT_ICONS)[number], string> = {
  cancel: "Free cancellation",
  "pay-later": "Pay later",
  duration: "Duration",
  guide: "Guide",
  pickup: "Pickup",
  confirm: "Confirmation",
  group: "Group",
  hotel: "Hotel",
};

type EditorProps = {
  /** null = adding a new experience. */
  initial: AdminExperience | null;
  canEdit: boolean;
  otherExperiences: { slug: string; title: string }[];
};

export function ExperienceEditor(props: EditorProps) {
  return (
    <ConfirmProvider>
      <Editor {...props} />
    </ConfirmProvider>
  );
}

function Editor({ initial, canEdit, otherExperiences }: EditorProps) {
  const router = useRouter();
  const confirm = useConfirm();
  const isNew = initial === null;
  const [data, setData] = useState<Experience>(() => initial?.experience ?? blankExperience());
  const [saved, setSaved] = useState<Experience>(data);
  const [version, setVersion] = useState(initial?.version ?? "");
  const [pubStatus, setPubStatus] = useState<AdminExperienceStatus>(initial?.status ?? "draft");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "saving" || status.kind === "publishing";
  const dirty = data !== saved;

  // Unsaved changes: links inside the site (sidebar, "Experiences", the user menu…) ask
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
        router.push(url.pathname + url.search + url.hash);
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, confirm, router]);

  const active = useActiveSection(SECTIONS.map((s) => s.id));

  const set = (path: Path, value: unknown) => {
    setData((d) => setAt(d, path, value));
    const key = path.join(".");
    if (Object.keys(errors).some((k) => k === key || k.startsWith(`${key}.`))) {
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k === key || k.startsWith(`${key}.`)))));
    }
    if (status.kind === "saved" || status.kind === "failed") setStatus({ kind: "idle" });
  };

  async function send<T>(url: string, method: string, body: unknown): Promise<ApiBody<T> | null> {
    try {
      const res = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const reply = (await res.json()) as ApiBody<T>;
      if (!reply.ok && reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      return reply;
    } catch {
      setStatus({ kind: "failed", message: "Couldn't reach the server. Nothing was saved. Try again." });
      return null;
    }
  }

  async function save() {
    if (busy) return;
    const local = experienceSchema.safeParse(data);
    if (!local.success) return showErrors(issueFields(local.error));

    setErrors({});
    setStatus({ kind: "saving" });
    const reply = isNew
      ? await send<AdminExperience>(`${ADMIN_API}/experiences/`, "POST", { experience: data })
      : await send<AdminExperience>(`${ADMIN_API}/experiences/${initial.id}/`, "PUT", { experience: data, version });
    if (!reply) return;
    if (!reply.ok) {
      if (reply.error.fields) return showErrors(reply.error.fields, reply.error.message);
      return setStatus({ kind: "failed", message: reply.error.message, conflict: reply.error.code === "CONFLICT" });
    }
    const result = reply.data!;
    if (isNew) {
      setSaved(data); // no warning while leaving for the new page
      router.replace(`${ADMIN_PATHS.experiences}${result.id}/`);
      return;
    }
    setData(result.experience);
    setSaved(result.experience);
    setVersion(result.version);
    setStatus({ kind: "saved", message: pubStatus === "published" ? "Saved. The website shows the change now." : "Saved. It's a draft, so the website doesn't show it yet." });
    router.refresh();
  }

  async function changePublished(next: AdminExperienceStatus) {
    if (busy || isNew || dirty) return;
    setStatus({ kind: "publishing" });
    const reply = await send<AdminExperience>(`${ADMIN_API}/experiences/${initial.id}/status/`, "PATCH", { status: next });
    if (!reply) return;
    if (!reply.ok) {
      if (reply.error.fields) return showErrors(reply.error.fields, reply.error.message);
      return setStatus({ kind: "failed", message: reply.error.message });
    }
    setPubStatus(reply.data!.status);
    setVersion(reply.data!.version);
    setStatus({ kind: "saved", message: next === "published" ? "Published. It's on the website now." : "Unpublished. Its page now answers “not found”." });
    router.refresh();
  }

  function showErrors(found: Record<string, string>, message = "Please fix the highlighted fields.") {
    setErrors(found);
    setStatus({ kind: "failed", message });
  }

  const errorKeys = Object.keys(errors);
  const sectionErrors = (roots: readonly string[]) => errorKeys.filter((k) => roots.includes(k.split(".")[0]!)).length;

  return (
    <EditorProvider value={{ data, set, errors, disabled: !canEdit || busy }}>
      {/* Action bar: stays under the admin header while scrolling. */}
      <div className="sticky top-16 z-20 -mx-4 mb-6 border-b border-ink/10 bg-cloud/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2">
          <ExperienceStatusPill status={pubStatus} />
          {dirty && canEdit ? <span className="text-[0.88rem] font-medium text-river">Unsaved changes</span> : null}
          {!canEdit ? <span className="text-[0.88rem] text-moss">View only. Ask an admin for edit access.</span> : null}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!isNew && pubStatus === "published" ? (
              <a href={`/experiences/${initial.slug}/`} target="_blank" rel="noopener noreferrer" className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}>
                View on site <ArrowUpRightIcon />
              </a>
            ) : null}
            {canEdit && !isNew ? (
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
                {status.kind === "saving" ? "Saving…" : isNew ? "Add as draft" : "Save"}
              </button>
            ) : null}
          </div>
        </div>
        <div role="status" aria-live="polite" className="mx-auto max-w-6xl empty:hidden">
          {status.kind === "failed" ? (
            <div className={`${errorBox} mt-3`}>
              <p>{status.message}</p>
              {status.conflict ? (
                <button type="button" className="mt-2 font-semibold underline" onClick={() => window.location.reload()}>
                  Reload (your unsaved changes will be lost)
                </button>
              ) : null}
              {errorKeys.length ? <ErrorSummary errors={errors} /> : null}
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

      <div className="mx-auto grid max-w-6xl items-start gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Form sections" className="hidden lg:sticky lg:top-36 lg:block">
          <ul className="flex flex-col gap-0.5 text-[0.92rem]">
            {SECTIONS.map((s) => {
              const n = sectionErrors(s.roots);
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
                    {s.title}
                    {n ? <span className="rounded-full bg-alert/10 px-1.5 text-[0.75rem] font-medium text-alert">{n}</span> : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          <Section id="basics" title="Basics">
            <Text path={["title"]} label="Title" wide />
            {isNew ? (
              <Text path={["slug"]} label="Address" wide hint="The end of the page address: /experiences/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">/experiences/{data.slug}/</span> (fixed)
              </p>
            )}
            <Text path={["location", "name"]} label="Place" hint="Shown under the title, e.g. “Shillong”." />
            <Text path={["location", "region"]} label="Region" hint="e.g. “Meghalaya”. Links to its destination page when there is one." />
            <Text path={["location", "href"]} label="Place link" optional hint="Optional page for the place." />
            <Text path={["badge"]} label="Badge" optional hint="Small ribbon by the title, e.g. “Top rated”." />
            <Select
              path={["duration", "type"]}
              label="Length"
              options={[
                { value: "hourly", label: "A few hours" },
                { value: "day", label: "One day" },
                { value: "multi", label: "Several days" },
              ]}
            />
            <Text path={["duration", "label"]} label="Duration text" hint="e.g. “3 days, 2 nights”." />
            <Lines path={["categories"]} label="Categories" rows={3} />
            <LongText path={["summary"]} label="Summary" rows={3} hint="One or two sentences at the top of the page." />
          </Section>

          <Section id="seo" title="Search engines" text="What Google shows for this page.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={60} hint="About 60 characters at most." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
          </Section>

          <Section id="photos" title="Photos" text="The first photo is the cover and the card image.">
            <List path={["gallery"]} label="Photos" make={newImage} min={1} addLabel="Add photo" title={(p: { alt: string; src: string }) => p.alt || p.src || "New photo"}>
              {(p) => <ImageFields path={p} />}
            </List>
          </Section>

          <Section id="facts" title="Key facts" text="The row of icons under the photos.">
            <List
              path={["facts"]}
              label="Facts"
              make={() => ({ icon: "duration" as const, title: "", text: "" })}
              addLabel="Add fact"
              title={(f: { title: string }) => f.title || "New fact"}
            >
              {(p) => (
                <>
                  <Select path={[...p, "icon"]} label="Icon" options={FACT_ICONS.map((i) => ({ value: i, label: FACT_ICON_LABELS[i] }))} />
                  <Text path={[...p, "title"]} label="Title" />
                  <Text path={[...p, "text"]} label="Text" wide />
                </>
              )}
            </List>
          </Section>

          <Section id="overview" title="Overview">
            <Lines path={["highlights"]} label="Highlights" rows={5} />
            <Lines path={["description"]} label="Description" paragraphs rows={8} />
          </Section>

          <Section id="included" title="What’s included">
            <Lines path={["includes"]} label="Included" rows={5} />
            <Lines path={["excludes"]} label="Not included" rows={4} />
            <Lines path={["notSuitableFor"]} label="Not suitable for" rows={3} />
          </Section>

          <Section id="know" title="Good to know">
            <List
              path={["importantInfo"]}
              label="Groups of notes"
              make={() => ({ title: "", items: [] as string[] })}
              addLabel="Add group"
              title={(g: { title: string }) => g.title || "New group"}
            >
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Heading" wide />
                  <Lines path={[...p, "items"]} label="Notes" />
                </>
              )}
            </List>
            <Optional path={["meetingPoint"]} label="Has a meeting point" make={() => ({ title: "", text: "" })}>
              <Text path={["meetingPoint", "title"]} label="Heading" wide />
              <LongText path={["meetingPoint", "text"]} label="Where to meet" rows={3} />
            </Optional>
          </Section>

          <Section id="packages" title="Packages and prices" text="What visitors choose from. Each package has its own prices, day plan and stays.">
            <List path={["packages"]} label="Packages" make={newPackage} min={1} addLabel="Add package" title={(k: { name: string }) => k.name || "New package"}>
              {(p) => <PackageFields path={p} />}
            </List>
          </Section>

          <Section id="reviews" title="Rating and reviews">
            <Row>
              <NumberField path={["rating", "average"]} label="Average rating" step={0.1} hint="0 to 5, e.g. 4.8." />
              <NumberField path={["rating", "count"]} label="Number of ratings" />
            </Row>
            <List path={["rating", "breakdown"]} label="Scores by topic" make={() => ({ label: "", score: 5 })} addLabel="Add score" title={(b: { label: string; score: number }) => `${b.label || "New score"} · ${b.score}`}>
              {(p) => (
                <>
                  <Text path={[...p, "label"]} label="Topic" />
                  <NumberField path={[...p, "score"]} label="Score" step={0.1} hint="0 to 5." />
                </>
              )}
            </List>
            <List path={["reviews"]} label="Reviews" make={newReview} addLabel="Add review" title={(r: { name: string; rating: number }) => `${r.name || "New review"} · ${r.rating}★`}>
              {(p) => (
                <>
                  <Text path={[...p, "name"]} label="Name" />
                  <Text path={[...p, "country"]} label="Country" optional />
                  <Text path={[...p, "date"]} label="Date" hint="YYYY-MM-DD" />
                  <NumberField path={[...p, "rating"]} label="Stars" hint="1 to 5." />
                  <Text path={[...p, "packageName"]} label="Package booked" optional wide />
                  <LongText path={[...p, "text"]} label="Review" rows={4} />
                  <Optional path={[...p, "reply"]} label="Has a reply from us" make={() => ({ date: new Date().toISOString().slice(0, 10), text: "" })}>
                    <Text path={[...p, "reply", "date"]} label="Reply date" hint="YYYY-MM-DD" />
                    <LongText path={[...p, "reply", "text"]} label="Reply" rows={3} />
                  </Optional>
                </>
              )}
            </List>
          </Section>

          <Section id="faqs" title="FAQs">
            <List path={["faqs"]} label="Questions" make={() => ({ question: "", answer: "" })} addLabel="Add question" title={(q: { question: string }) => q.question || "New question"}>
              {(p) => (
                <>
                  <Text path={[...p, "question"]} label="Question" wide />
                  <LongText path={[...p, "answer"]} label="Answer" rows={3} />
                </>
              )}
            </List>
          </Section>

          <Section id="links" title="Related and links">
            <Lines
              path={["related"]}
              label="“You might also like”"
              rows={3}
              hint={`Addresses of other experiences. ${otherExperiences.length ? `Available: ${otherExperiences.map((e) => e.slug).join(", ")}.` : ""} Drafts are skipped on the website.`}
            />
            <List
              path={["tagGroups"]}
              label="Link blocks at the bottom"
              make={() => ({ title: "", links: [{ label: "", href: "" }] })}
              addLabel="Add link block"
              title={(g: { title: string }) => g.title || "New link block"}
            >
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Heading" wide />
                  <List path={[...p, "links"]} label="Links" make={() => ({ label: "", href: "" })} min={1} addLabel="Add link" title={(l: { label: string }) => l.label || "New link"}>
                    {(lp) => (
                      <>
                        <Text path={[...lp, "label"]} label="Text" />
                        <Text path={[...lp, "href"]} label="Address" hint="e.g. /shillong-tourism/" />
                      </>
                    )}
                  </List>
                </>
              )}
            </List>
          </Section>

          {isNew && canEdit ? (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={save} disabled={busy} className={primaryButton}>
                {status.kind === "saving" ? <span aria-hidden="true" className={spinner} /> : null}
                Add as draft
              </button>
              <Link href={ADMIN_PATHS.experiences} className={secondaryButton}>
                Cancel
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </EditorProvider>
  );
}

function PackageFields({ path }: { path: Path }) {
  return (
    <>
      <Text path={[...path, "name"]} label="Package name" wide />
      <Text path={[...path, "tag"]} label="Ribbon" optional hint="e.g. “Most popular”, “30% off”." />
      <Text path={[...path, "summary"]} label="One-line summary" optional />
      <Lines path={[...path, "chips"]} label="Facts shown on the package" rows={3} hint="e.g. “Free cancellation (24 hours notice)”." />
      <Select
        path={[...path, "pricingMode"]}
        label="How it's priced"
        wide
        options={[
          { value: "group", label: "One price for the whole group, by group size" },
          { value: "per-unit", label: "A price per person or seat type, added up" },
        ]}
      />
      <Toggle path={[...path, "askGroupSize"]} label="Ask how many travellers" hint="Off: the cheapest price is used and no number is asked." />
      <List
        path={[...path, "priceOptions"]}
        label="Prices"
        hint="Group pricing: the ranges must not overlap. Prices in rupees."
        make={newPriceOption}
        min={1}
        addLabel="Add price"
        title={(o: { label: string; price: number }) => `₹${Number.isFinite(o.price) ? o.price.toLocaleString("en-IN") : "?"} · ${o.label || "New price"}`}
      >
        {(p) => (
          <>
            <Text path={[...p, "label"]} label="Label" hint="e.g. “2 people”, “Adult”." wide />
            <NumberField path={[...p, "guests", "min"]} label="Covers at least (people)" />
            <NumberField path={[...p, "guests", "max"]} label="Covers at most (people)" />
            <NumberField path={[...p, "price"]} label="Price" prefix="₹" />
            <NumberField path={[...p, "compareAt"]} label="Was price" prefix="₹" optional hint="Optional, shown struck through." />
          </>
        )}
      </List>
      <List path={[...path, "itinerary"]} label="Day plan" make={newDay} min={1} addLabel="Add day" title={(d: { title: string }, i) => d.title || `Day ${i + 1}`}>
        {(dp) => (
          <>
            <Text path={[...dp, "title"]} label="Day heading" wide />
            <List
              path={[...dp, "stops"]}
              label="Stops"
              make={newStop}
              min={1}
              addLabel="Add stop"
              title={(s: { title: string; time?: string }) => `${s.time ? `${s.time} · ` : ""}${s.title || "New stop"}`}
            >
              {(sp) => (
                <>
                  <Text path={[...sp, "title"]} label="Stop" wide />
                  <Select
                    path={[...sp, "kind"]}
                    label="Kind"
                    options={[
                      { value: "start", label: "Start" },
                      { value: "visit", label: "Visit" },
                      { value: "transfer", label: "Drive / transfer" },
                      { value: "meal", label: "Meal" },
                      { value: "stay", label: "Overnight stay" },
                      { value: "end", label: "End" },
                    ]}
                  />
                  <Text path={[...sp, "time"]} label="Time" optional hint="e.g. 09:00" />
                  <Text path={[...sp, "duration"]} label="How long" optional hint="e.g. “1 hour”." />
                  <Lines path={[...sp, "tags"]} label="Tags" rows={2} hint="e.g. “Guided”, “Photo stop”." />
                  <LongText path={[...sp, "text"]} label="Details" optional rows={3} />
                  <Optional path={[...sp, "image"]} label="Has a photo" make={newImage}>
                    <ImageFields path={[...sp, "image"]} />
                  </Optional>
                </>
              )}
            </List>
          </>
        )}
      </List>
      <List path={[...path, "hotels"]} label="Stays" make={newHotel} addLabel="Add stay" title={(h: { name: string; place: string }) => [h.place, h.name].filter(Boolean).join(" · ") || "New stay"}>
        {(hp) => (
          <>
            <Text path={[...hp, "place"]} label="Town" />
            <Text path={[...hp, "name"]} label="Hotel" hint="e.g. “Hotel Polo Tower or similar”." />
            <NumberField path={[...hp, "stars"]} label="Stars" optional hint="1 to 5." />
            <NumberField path={[...hp, "nights"]} label="Nights" optional />
            <Optional path={[...hp, "image"]} label="Has a cover photo" make={newImage}>
              <ImageFields path={[...hp, "image"]} />
            </Optional>
            <List path={[...hp, "images"]} label="More photos" make={newImage} addLabel="Add photo" title={(im: { alt: string; src: string }) => im.alt || im.src || "New photo"}>
              {(ip) => <ImageFields path={ip} />}
            </List>
          </>
        )}
      </List>
    </>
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

function Section({ id, title, text, children }: { id: string; title: string; text?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`${card} scroll-mt-40 p-5 sm:p-7`}>
      <h2 id={`${id}-title`} className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
        {title}
      </h2>
      {text ? <p className="mt-1 text-[0.9rem] text-moss">{text}</p> : null}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/* ----------------------------------------------------------- Error summary */

const NAMES: Record<string, string> = {
  title: "Title", slug: "Address", seo: "Search engines", location: "Place", name: "Name", region: "Region", href: "Link",
  duration: "Duration", type: "Length", label: "Label", summary: "Summary", badge: "Badge", categories: "Categories",
  gallery: "Photo", src: "Photo address", alt: "Description", facts: "Key fact", icon: "Icon", text: "Text",
  highlights: "Highlights", description: "Description", includes: "Included", excludes: "Not included", notSuitableFor: "Not suitable for",
  importantInfo: "Good-to-know group", items: "Notes", meetingPoint: "Meeting point",
  packages: "Package", chips: "Facts", pricingMode: "Pricing", priceOptions: "Price", guests: "People", min: "at least", max: "at most",
  price: "Price", compareAt: "Was price", itinerary: "Day", stops: "Stop", time: "Time", kind: "Kind", tags: "Tags",
  hotels: "Stay", place: "Town", stars: "Stars", nights: "Nights", image: "Photo", images: "Photo",
  rating: "Rating", average: "Average", count: "Number of ratings", breakdown: "Score", score: "Score",
  reviews: "Review", country: "Country", date: "Date", packageName: "Package booked", reply: "Reply",
  faqs: "FAQ", question: "Question", answer: "Answer", related: "Related", tagGroups: "Link block", links: "Link",
};

/** "packages.0.priceOptions.1.price" → "Package 1 › Price 2 › Price". */
function readablePath(key: string): string {
  const parts: string[] = [];
  for (const seg of key.split(".")) {
    if (/^\d+$/.test(seg) && parts.length) parts[parts.length - 1] += ` ${Number(seg) + 1}`;
    else parts.push(NAMES[seg] ?? seg);
  }
  return parts.join(" › ");
}

/** The first problems, each a button that jumps to its field (opening closed items). */
function ErrorSummary({ errors }: { errors: Record<string, string> }) {
  const entries = Object.entries(errors);
  const jump = (key: string) => {
    const segments = key.split(".");
    // The field itself, or the nearest list or section that has an id.
    let el: HTMLElement | null = null;
    for (let n = segments.length; n > 0 && !el; n--) el = document.getElementById(fieldId(segments.slice(0, n)));
    el ??= document.getElementById(SECTIONS.find((s) => (s.roots as readonly string[]).includes(segments[0]!))?.id ?? "basics");
    if (!el) return;
    for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) d.open = true;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || el.tabIndex >= 0) el.focus({ preventScroll: true });
  };
  return (
    <ul className="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto text-[0.88rem]">
      {entries.slice(0, 12).map(([key, message]) => (
        <li key={key}>
          <button type="button" onClick={() => jump(key)} className="text-left underline decoration-alert/40 underline-offset-2 hover:decoration-alert">
            {readablePath(key)}: {message}
          </button>
        </li>
      ))}
      {entries.length > 12 ? <li>…and {entries.length - 12} more.</li> : null}
    </ul>
  );
}
