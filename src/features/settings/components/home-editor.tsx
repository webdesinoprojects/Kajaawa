"use client";

/**
 * Admin → Home page (rebuilt 15 Dec 2026, like the destination editor): one box per section
 * of the home page, top to bottom in the page's own order, each named after its heading as
 * typed (the side menu follows). The order of the sections is fixed (decided again 15 Dec
 * 2026); the tabs inside "Tour packages" and the photo-card rows can be added, removed and
 * moved. A photo-card row shows the pages that tick it (Admin → Pages), arranged here.
 * Every box links to its place on the home page.
 */
import Link from "next/link";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { homeSchema, type HomeSettings } from "@/content/settings/schema";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { FieldShell, fieldId, getAt, ImageFields, List, LongText, Row, SharePhotoField, Text, textareaClass, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { ArrangeList, type ArrangeItem } from "@/features/destinations/components/editor/arrange-list";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { TourPicker } from "@/features/pages/components/editor/tour-picker";
import { ArrowUpRightIcon } from "@/ui/icons";
import type { AdminSetting, HomeOptions, HomeRowTick, LinkablePage } from "../settings-admin.types";

/** The menu and the error list, from the form as it is: the boxes take their headings as typed. */
function sectionsOf(data: HomeSettings): readonly EditorSection[] {
  return [
    { id: "top", title: "Top of the page", roots: ["headline", "heroPhotos", "intro.0", "heroTexts"] },
    { id: "about", title: "About (the large statement)", roots: ["intro", "introPhotos", "readMore"] },
    { id: "tours", title: "Tour packages (tabs)", roots: ["tourRows"] },
    { id: "day", title: data.dayTours?.title || "Day tours", roots: ["dayTours"] },
    { id: "find", title: data.findBanner?.title || "“Couldn't find” banner", roots: ["findBanner"] },
    ...(data.pageRows ?? []).map((row, i) => ({ id: `row-${i}`, title: row.title || "New row", roots: i === 0 ? ["pageRows", `pageRows.${i}`] : [`pageRows.${i}`] })),
    { id: "cabs", title: data.cabServices?.title || "Cab services", roots: ["cabServices"] },
    { id: "seo", title: "Search engines", roots: ["seo"] },
  ];
}

const NAMES: Record<string, string> = {
  headline: "Headline", heroPhotos: "Top photo", intro: "Intro", introPhotos: "Intro photo", tourRows: "Tour tab", tours: "Tour",
  dayTours: "Day tours", pageRows: "Photo-card row", order: "Card order", cabServices: "Cab services", links: "Link", description: "Description", src: "Photo address", alt: "Description",
  heroTexts: "Top of the page", enquiryButton: "Enquiry button", whatsappLabel: "WhatsApp text", searchHints: "Search hint", searchButton: "Search button", filmDescription: "Film description",
  readMore: "Read more button", more: "Read more", less: "Read less", findBanner: "“Couldn't find” banner", text: "Second line",
};

const check = (data: HomeSettings) => {
  const parsed = homeSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

/** "See on the page": the home page at this section, in a new tab. */
function OnPage({ hash, children }: { hash: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <span>{children}</span>
      <a href={`/#${hash}`} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 font-medium text-river underline underline-offset-4">
        See on the page <ArrowUpRightIcon />
      </a>
    </span>
  );
}

/** Choose a page. `fill`: when chosen, empty boxes beside it take the page's title (and photo). */
function PagePicker({ path, pages, fill }: { path: Path; pages: LinkablePage[]; fill: { title: Path; image?: Path } }) {
  const { data, set, errors, disabled } = useEditor();
  const value = (getAt(data, path) as string | undefined) ?? "";
  const id = fieldId(path);
  const error = errors[path.join(".")];
  return (
    <FieldShell id={id} label="Page" error={error} wide>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        className={inputClass(Boolean(error))}
        onChange={(e) => {
          const page = pages.find((p) => p.value === e.target.value);
          set(path, e.target.value);
          if (!page) return;
          if (!getAt(data, fill.title)) set(fill.title, page.title.slice(0, 80));
          if (fill.image && !getAt(data, fill.image)) set(fill.image, page.image);
        }}
      >
        <option value="">Choose a page…</option>
        {value && !pages.some((p) => p.value === value) ? <option value={value}>{value}</option> : null}
        {pages.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function HomeEditor({ initial, canEdit, options }: { initial: AdminSetting<HomeSettings>; canEdit: boolean; options: HomeOptions }) {
  return (
    <ContentEditor<HomeSettings>
      bodyKey="content"
      api={`${ADMIN_API}/settings/home/`}
      adminPath={ADMIN_PATHS.homePage}
      publicPath={() => "/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit={canEdit}
      sections={sectionsOf}
      names={NAMES}
    >
      {({ data }) => (
        <>
          <p className="rounded-2xl border border-ink/10 bg-white px-5 py-4 text-[0.92rem] text-moss">
            Every box below is one part of the home page, in the same order, top to bottom. The order of the parts is fixed. The tour list page (<span className="font-mono">/tours/</span>) has its own screen:{" "}
            <Link href={ADMIN_PATHS.toursPage} className="font-medium text-river hover:underline">
              edit its heading and search text
            </Link>
            .
          </p>

          <EditorSectionCard id="top" title="Top of the page" text={<OnPage hash="top">The big heading, the paragraph under it, the three photos, the search bar and the two buttons. The background film itself is fixed.</OnPage>}>
            <Row>
              {["Line 1", "Line 2 (indented)", "Line 3 (narrow)", "Line 4 (green)"].map((label, i) => (
                <Text key={label} path={["headline", i]} label={label} maxLength={18} />
              ))}
            </Row>
            <LongText path={["intro", 0]} label="Paragraph under the heading" rows={3} maxLength={1000} />
            <List path={["heroTexts", "searchHints"]} label="Search bar hints" hint="The words that roll through the search bar, one after another." make={() => ""} title={(h: string) => h || "New hint"} min={1} max={8} addLabel="Add hint">
              {(p) => <Text path={p} label="Hint" wide maxLength={40} />}
            </List>
            <Row>
              <Text path={["heroTexts", "searchButton"]} label="Search button" maxLength={20} />
              <Text path={["heroTexts", "enquiryButton"]} label="Enquiry button" maxLength={30} hint="Opens the enquiry form. Only this button: the floating buttons on every page keep their own text." />
            </Row>
            <Row>
              <Text path={["heroTexts", "whatsappLabel"]} label="WhatsApp button text" maxLength={30} hint="Shown before the number, which comes from Site settings." />
              <Text path={["heroTexts", "filmDescription"]} label="Background film description" maxLength={200} hint="Not shown: read aloud to people using a screen reader." />
            </Row>
            {["Large photo", "Small photo, left", "Small photo, right"].map((label, i) => (
              <ImageFields key={label} path={["heroPhotos", i]} label={label} />
            ))}
          </EditorSectionCard>

          <EditorSectionCard id="about" title="About (the large statement)" text={<OnPage hash="about">The part under the top of the page: the large statement, the text after it, and two side photos.</OnPage>}>
            <LongText path={["intro", 1]} label="Large statement" rows={3} maxLength={1000} hint="The big sentence that opens this part." />
            <MoreIntro />
            <Row>
              <Text path={["readMore", "more"]} label="“Read more” button" maxLength={30} hint="Phones only: opens the rest of the text." />
              <Text path={["readMore", "less"]} label="“Read less” button" maxLength={30} hint="Closes it again." />
            </Row>
            <ImageFields path={["introPhotos", 0]} label="Side photo, left" />
            <ImageFields path={["introPhotos", 1]} label="Side photo, right" />
          </EditorSectionCard>

          <EditorSectionCard id="tours" title="Tour packages (tabs)" text={<OnPage hash="tours">The tabs of tour cards. Each card shows the tour&apos;s own photo, title, duration and price; draft tours stay hidden.</OnPage>}>
            <List path={["tourRows"]} label="Tabs" make={() => ({ title: "", tours: [] as string[] })} addLabel="Add tab" title={(r: { title: string }) => r.title || "New tab"}>
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Tab title" wide />
                  <TourPicker path={[...p, "tours"]} tours={options.tours} />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="day" title={data.dayTours?.title || "Day tours"} text={<OnPage hash="day-tours">The single-activity tours, in their own dark green part.</OnPage>}>
            <Text path={["dayTours", "title"]} label="Section title" wide />
            <TourPicker path={["dayTours", "tours"]} tours={options.tours} />
          </EditorSectionCard>

          <EditorSectionCard id="find" title={data.findBanner?.title || "“Couldn't find” banner"} text={<OnPage hash="find">The dark banner under the day tours. Clicking it opens the enquiry form.</OnPage>}>
            <Text path={["findBanner", "title"]} label="First line (big)" wide maxLength={80} />
            <Text path={["findBanner", "text"]} label="Second line" wide maxLength={160} />
          </EditorSectionCard>

          {(data.pageRows ?? []).map((row, i) => (
            <PageRowCard key={row.id || `new-${i}`} index={i} count={data.pageRows.length} ticks={options.rowPages} />
          ))}
          <AddRow />

          <EditorSectionCard id="cabs" title={data.cabServices?.title || "Cab services"} text={<OnPage hash="cabs">The list of routes at the bottom of the page. A link to an unpublished page is hidden.</OnPage>}>
            <Text path={["cabServices", "title"]} label="Section title" wide />
            <List path={["cabServices", "links"]} label="Links" make={() => ({ label: "", href: "" })} addLabel="Add link" title={(l: { label: string; href: string }) => l.label || l.href || "New link"}>
              {(p) => (
                <>
                  <PagePicker path={[...p, "href"]} pages={options.pages} fill={{ title: [...p, "label"] }} />
                  <Text path={[...p, "label"]} label="Link text" wide />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show for the home page.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={200} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={500} hint="About 160 characters show." />
            <SharePhotoField path={["seo", "image"]} fallback="it uses the site's default share photo (Admin → Site settings)" />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}

type PageRow = HomeSettings["pageRows"][number];

/**
 * One photo-card row ("Our Camping Tours"): its title, moving and removing it, and the
 * pages that tick it in the order they show. Pages are ticked on their own screen.
 */
function PageRowCard({ index, count, ticks }: { index: number; count: number; ticks: HomeRowTick[] }) {
  const { data, set, disabled } = useEditor();
  const confirm = useConfirm();
  const row = (getAt(data, ["pageRows", index]) as PageRow | undefined) ?? { id: "", title: "", order: [] };
  const items: ArrangeItem[] = row.id
    ? ticks
        .filter((t) => t.rows.includes(row.id))
        .map((t) => ({ key: t.path, title: t.title, note: t.draft ? "draft, not shown" : undefined, href: `${ADMIN_PATHS.pages}${t.id}/`, createdAt: t.createdAt }))
    : [];
  const moveTo = (to: number) =>
    set(["pageRows"], (rows: PageRow[]) => {
      const next = rows.slice();
      const [moved] = next.splice(index, 1);
      next.splice(to, 0, moved!);
      return next;
    });
  const remove = async () => {
    const ok = await confirm({
      title: `Remove “${row.title || "this row"}”?`,
      text: items.length
        ? `It leaves the home page when you save. The ${items.length} ${items.length === 1 ? "page" : "pages"} ticked into it stay as they are; their tick shows as “Removed row” on their own screen, to clear there.`
        : "It leaves the home page when you save.",
      confirmLabel: "Remove row",
      cancelLabel: "Keep it",
      danger: true,
    });
    if (ok) set(["pageRows"], (rows: PageRow[]) => rows.filter((_, i) => i !== index));
  };

  return (
    <EditorSectionCard
      id={`row-${index}`}
      title={row.title || "New row"}
      text={
        row.id ? (
          <OnPage hash={`row-${row.id}`}>A row of photo cards that open pages. Which pages it shows is ticked on each page, in Admin → Pages.</OnPage>
        ) : (
          "A new row of photo cards. Save, then tick pages into it on their own screens in Admin → Pages."
        )
      }
    >
      <Text path={["pageRows", index, "title"]} label="Row title" wide maxLength={80} />
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="button" className={`${secondaryButton} h-9 px-4 text-[0.85rem]`} disabled={disabled || index === 0} onClick={() => moveTo(index - 1)}>
          ↑ Move up
        </button>
        <button type="button" className={`${secondaryButton} h-9 px-4 text-[0.85rem]`} disabled={disabled || index === count - 1} onClick={() => moveTo(index + 1)}>
          ↓ Move down
        </button>
        <button type="button" className={`${secondaryButton} h-9 px-4 text-[0.85rem] text-alert`} disabled={disabled} onClick={remove}>
          Remove row
        </button>
      </div>
      <ArrangeList
        path={["pageRows", index, "order"]}
        label="Pages in this row"
        items={items}
        empty={
          row.id ? (
            <>
              No page ticks this row yet. Open a page in{" "}
              <Link href={ADMIN_PATHS.pages} className="font-medium text-river underline underline-offset-4">
                Admin → Pages
              </Link>{" "}
              and tick “{row.title}” on its Settings tab. A row with no published pages stays hidden.
            </>
          ) : (
            "Save first; then pages can tick this row."
          )
        }
      />
      {row.id && items.length ? (
        <p className="text-[0.85rem] text-moss sm:col-span-2">
          To add or take away a page, tick or untick this row on that page&apos;s Settings tab in{" "}
          <Link href={ADMIN_PATHS.pages} className="font-medium text-river underline underline-offset-4">
            Admin → Pages
          </Link>
          . Drafts stay hidden on the home page.
        </p>
      ) : null}
    </EditorSectionCard>
  );
}

/** Adds an empty photo-card row under the others (it gets its id when saved). */
function AddRow() {
  const { set, disabled } = useEditor();
  return (
    <div className="flex justify-center">
      <button
        type="button"
        className={`${secondaryButton} h-10 px-5 text-[0.9rem]`}
        disabled={disabled}
        onClick={() => set(["pageRows"], (rows: PageRow[] = []) => [...rows, { id: "", title: "", order: [] }])}
      >
        + Add photo-card row
      </button>
    </div>
  );
}

/**
 * The intro paragraphs after the large statement (intro[2…]), typed with an empty line
 * between paragraphs. The first two stay in their own boxes, so adding a paragraph here
 * never moves the text under the heading or the statement.
 */
function MoreIntro() {
  const { data, set, errors, disabled } = useEditor();
  const intro = ((getAt(data, ["intro"]) as string[] | undefined) ?? []).slice();
  const rest = intro.slice(2);
  const toList = (text: string) => text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  const joined = rest.join("\n\n");
  const [text, setText] = useState(joined);
  // Show what was typed unless the saved list changed underneath (e.g. after a reload).
  const shown = toList(text).join("\n\n") === joined ? text : joined;
  const id = fieldId(["intro", "more"]);
  const error = Object.entries(errors).find(([k]) => /^intro\.([2-9]|1\d)$/.test(k))?.[1] ?? errors.intro;
  const hint = "The paragraphs after the statement, beside the photos. Leave an empty line between paragraphs. Up to 10.";
  return (
    <FieldShell id={id} label="More text" hint={hint} error={error} wide>
      <textarea
        id={id}
        rows={8}
        value={shown}
        disabled={disabled}
        onChange={(e) => {
          setText(e.target.value);
          set(["intro"], [intro[0] ?? "", intro[1] ?? "", ...toList(e.target.value)]);
        }}
        aria-invalid={Boolean(error)}
        className={textareaClass(Boolean(error))}
      />
    </FieldShell>
  );
}
