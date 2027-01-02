"use client";

/**
 * Admin → Home page (rebuilt 15 Dec 2026, like the destination editor): one box per section
 * of the home page, top to bottom in the page's own order, each named after its heading as
 * typed (the side menu follows). The order of the sections is fixed (decided again 15 Dec
 * 2026), but staff can add their own between them (30 Dec 2026, AddedGap); the tabs inside "Tour packages" and the photo-card rows can be added, removed and
 * moved. A photo-card row shows the pages that tick it (Admin → Pages), arranged here.
 * Every box links to its place on the home page.
 */
import Link from "next/link";
import { Fragment, useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { LINK_ICON_LABELS, LINK_ICONS } from "@/content/settings/icon-links";
import { DestinationCardsPicker } from "./destination-cards-picker";
import { HOME_FILM_DEFAULTS, homeSchema, MAX_TOP_DESTINATIONS, type HomeRowPick, type HomeSettings } from "@/content/settings/schema";
import { homeSlots } from "@/features/home/home-slots";
import { AddedGap, ADDED_NAMES, ADDED_TARGETS, addedEntries } from "@/features/sections/components/added-sections-editor";
import { LinkPagesProvider, PageLinkPicker, useLinkPages } from "@/features/links/components/page-link-picker";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { FieldShell, fieldId, FilmField, getAt, ImageFields, List, LongText, Optional, PhotoField, Row, Select, SharePhotoField, Text, textareaClass, Toggle, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { TourPicker } from "@/features/pages/components/editor/tour-picker";
import { ArrowUpRightIcon } from "@/ui/icons";
import type { AdminSetting, HomeOptions, LinkablePage } from "../settings-admin.types";

/** The menu and the error list, from the form as it is: the boxes take their headings as typed. */
function sectionsOf(data: HomeSettings): readonly EditorSection[] {
  const slots = homeSlots(data.pageRows ?? []);
  const added = (slot: string) => addedEntries(data.added, slots, slot);
  return [
    { id: "notice", title: "Notification bar", roots: ["notices"] },
    { id: "top", title: "Top of the page", roots: ["headline", "heroPhotos", "intro.0", "heroTexts", "showHeroFilm", "heroMedia"] },
    { id: "icon-links", title: "Icon links under the search", roots: ["iconLinks"] },
    ...added("icon-links"),
    { id: "top-destinations", title: data.topDestinations?.title || "Top destinations", roots: ["topDestinations"] },
    ...added("top-destinations"),
    ...added("film"),
    { id: "about", title: "About (the large statement)", roots: ["intro", "introPhotos", "readMore"] },
    ...added("about"),
    { id: "tours", title: "Tour packages (tabs)", roots: ["tourRows"] },
    ...added("tours"),
    { id: "day", title: data.dayTours?.title || "Day tours", roots: ["dayTours"] },
    ...added("day"),
    { id: "find", title: data.findBanner?.title || "“Couldn't find” banner", roots: ["findBanner"] },
    ...added("find"),
    ...(data.pageRows ?? []).flatMap((row, i) => [{ id: `row-${i}`, title: row.title || "New row", roots: i === 0 ? ["pageRows", `pageRows.${i}`] : [`pageRows.${i}`] }, ...(row.id ? added(`row-${row.id}`) : [])]),
    { id: "reviews", title: data.reviews?.title || "Reviews", roots: ["reviews"] },
    ...added("reviews"),
    { id: "why", title: data.why?.title || "Why choose us", roots: ["why"] },
    ...added("why"),
    { id: "cabs", title: data.cabServices?.title || "Cab services", roots: ["cabServices"] },
    ...added("cabs"),
    { id: "seo", title: "Search engines", roots: ["seo"] },
    { id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks"] },
  ];
}

const NAMES: Record<string, string> = {
  ...ADDED_NAMES,
  iconLinks: "Icon link", icon: "Icon", topDestinations: "Top destinations",
  notices: "Notification", bold: "Bold text", link: "Link", label: "Link text", from: "First day", until: "Last day", colour: "Colour",
  headline: "Headline", heroPhotos: "Top photo", intro: "Intro", introPhotos: "Intro photo", tourRows: "Tour tab", tours: "Tour",
  dayTours: "Day tours", pageRows: "Photo-card row", order: "Card order", cabServices: "Cab services", links: "Link", description: "Description", src: "Photo address", alt: "Description",
  showHeroFilm: "Looping film", heroTexts: "Top of the page", enquiryButton: "Enquiry button", whatsappLabel: "WhatsApp text", searchHints: "Search hint", searchButton: "Search button", filmDescription: "Film description",
  readMore: "Read more button", more: "Read more", less: "Read less", findBanner: "“Couldn't find” banner", text: "Second line", button: "Button text",
  picks: "Card", href: "Opens", image: "Card photo", why: "Why choose us", reasons: "Reason",
  heroMedia: "Film or photo", kind: "Film or photo", film: "Film address", poster: "Poster photo", photo: "Photo", reviews: "Reviews", show: "Show",
};

/** Every row of photo cards is in one part of the page. */
const ROW_TARGETS = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`row-${i}`, `[data-home-row="${i}"]`]));

/** Which part of the home page each section edits, for the live preview beside the form. */
const LIVE_PREVIEW: LivePreviewConfig<HomeSettings> = {
  kind: "home",
  targets: { notice: "top", top: "top", "icon-links": "#icon-links", "top-destinations": "#top-destinations", about: "#about", tours: "#tours", day: "#day-tours", find: "#find", reviews: "#reviews", why: "#why", cabs: "#cabs", "taxi-links": "end", ...ROW_TARGETS, ...ADDED_TARGETS },
};

const check = (data: HomeSettings) => {
  const parsed = homeSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

/**
 * What plays under the top of the page (client request, 19 Dec 2026): a film by its address
 * (a file on the site or a direct .mp4 / .webm link) with its poster photo, or one photo.
 */
function HeroMediaFields() {
  const { data } = useEditor();
  const kind = getAt(data, ["heroMedia", "kind"]) ?? "film";
  return (
    <>
      <Select
        path={["heroMedia", "kind"]}
        label="Show there"
        wide
        options={[
          { value: "film", label: "A looping film" },
          { value: "photo", label: "One photo" },
        ]}
      />
      {kind === "photo" ? (
        <ImageFields path={["heroMedia", "photo"]} label="Wide photo" />
      ) : (
        <>
          <FilmField
            path={["heroMedia", "film"]}
            maxLength={500}
            placeholder={HOME_FILM_DEFAULTS.film}
            hint={`A wide film (about 16:6) works best. The standard mountain film is ${HOME_FILM_DEFAULTS.film}.`}
          />
          <PhotoField path={["heroMedia", "poster"]} label="Poster photo" hint="Shown while the film loads, and if it can't play. Usually a still from the film." />
        </>
      )}
    </>
  );
}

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

/** A day a notification starts or ends on; empty = no limit. */
function DayField({ path, label, hint }: { path: Path; label: string; hint: string }) {
  const { data, set, errors, disabled } = useEditor();
  const id = fieldId(path);
  const error = errors[path.join(".")];
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input id={id} type="date" value={(getAt(data, path) as string | undefined) ?? ""} disabled={disabled} onChange={(e) => set(path, e.target.value)} aria-invalid={Boolean(error)} className={inputClass(Boolean(error))} />
    </FieldShell>
  );
}

/** The bar above the menu (client request, 29 Dec 2026). */
function NoticeFields() {
  return (
    <>
      <Toggle path={["notices", "show"]} label="Show on the website" hint="Off: the bar is hidden and your notifications are kept here for next time." />
      <Select
        path={["notices", "colour"]}
        label="Colour"
        options={[
          { value: "dark", label: "Dark green" },
          { value: "green", label: "Bright green" },
          { value: "mint", label: "Light mint" },
        ]}
      />
      <List path={["notices", "items"]} label="Notifications" hint="With more than one, they take turns every few seconds, in this order." make={() => ({ bold: "", text: "", from: "", until: "" })} title={(n: { bold: string; text: string }) => [n.bold, n.text].filter(Boolean).join(" · ") || "New notification"} max={6} addLabel="Add notification">
        {(p) => (
          <>
            <Text path={[...p, "bold"]} label="Bold text" optional maxLength={40} hint="e.g. “Festive Sale”. Comes first." />
            <Text path={[...p, "text"]} label="Text" wide maxLength={140} hint="e.g. “Save up to 40% on your trip”. Short texts look best on phones." />
            <Optional path={[...p, "link"]} label="Add a link" make={() => ({ label: "View offers", href: "" })}>
              <Text path={[...p, "link", "label"]} label="Link text" maxLength={30} />
              <PageLinkPicker path={[...p, "link", "href"]} label="Opens" />
            </Optional>
            <DayField path={[...p, "from"]} label="First day (optional)" hint="Empty: shows right away." />
            <DayField path={[...p, "until"]} label="Last day (optional)" hint="Shows until the end of this day, then goes away by itself. Empty: no end." />
          </>
        )}
      </List>
    </>
  );
}

export function HomeEditor({ initial, canEdit, options }: { initial: AdminSetting<HomeSettings>; canEdit: boolean; options: HomeOptions }) {
  return (
    <LinkPagesProvider pages={options.linkPages}>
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
      livePreview={LIVE_PREVIEW}
    >
      {({ data }) => {
        const slots = homeSlots(data.pageRows ?? []);
        return (
        <>
          <p className="rounded-2xl border border-ink/10 bg-white px-5 py-4 text-[0.92rem] text-moss">
            Every box below is one part of the home page, in the same order, top to bottom. The order of these parts is fixed; “Add section here” puts your own section between any two of them. Three list pages have their own screens:{" "}
            <Link href={ADMIN_PATHS.toursPage} className="font-medium text-river hover:underline">
              all tours (/tours/)
            </Link>
            ,{" "}
            <Link href={ADMIN_PATHS.attractionsPage} className="font-medium text-river hover:underline">
              all attractions (/attractions/)
            </Link>{" "}
            and{" "}
            <Link href={ADMIN_PATHS.thingsPage} className="font-medium text-river hover:underline">
              all things to do (/things-to-do/)
            </Link>
            .
          </p>

          <EditorSectionCard id="notice" title="Notification bar" text="A thin line above the menu, on the home page only: a sale, an offer, a notice. It is always open: visitors can't close it.">
            <NoticeFields />
          </EditorSectionCard>

          <EditorSectionCard id="top" title="Top of the page" text={<OnPage hash="top">The big heading, the paragraph under it, the three photos, the search bar, and the looping film or photo under them (switch it off, or put another film or one photo there, below).</OnPage>}>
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
              <Text path={["heroTexts", "filmDescription"]} label="Background film description" maxLength={200} hint="Not shown: read aloud to people using a screen reader." />
            </Row>
            {["Large photo", "Small photo, left", "Small photo, right"].map((label, i) => (
              <ImageFields key={label} path={["heroPhotos", i]} label={label} />
            ))}
            <Toggle
              path={["showHeroFilm"]}
              label="Show the looping film"
              hint="The wide film (or photo) under the top of the page on tablets and computers (phones never show it). Off: the page goes straight on without it."
            />
            {data.showHeroFilm !== false ? <HeroMediaFields /> : null}
          </EditorSectionCard>

          <EditorSectionCard id="icon-links" title="Icon links under the search" text={<OnPage hash="icon-links">The icons in one line under the search bar, each opening a page: Destinations, Tours, Cabs or anything else. A link whose page isn&apos;t live is hidden; with none, there are no icons.</OnPage>}>
            <List path={["iconLinks"]} label="Links, in order" hint="Four fit side by side on a computer and three on a phone. With more, the line scrolls sideways." make={() => ({ icon: "destination" as const, label: "", href: "" })} title={(l: { label: string }) => l.label || "New link"} max={12} addLabel="Add icon link">
              {(p) => (
                <>
                  <Select path={[...p, "icon"]} label="Icon" options={LINK_ICONS.map((value) => ({ value, label: LINK_ICON_LABELS[value] }))} />
                  <PhotoField uncropped path={[...p, "image"]} label="Your own icon (optional)" hint="Shown instead of the icon picked above, in its own colours. Best: a square PNG or WebP with a transparent background, about 200 × 200. Take it off (✕) to use the picked icon again." />
                  <Text path={[...p, "label"]} label="Text under it" maxLength={24} />
                  <PageLinkPicker path={[...p, "href"]} label="Opens" />
                </>
              )}
            </List>
          </EditorSectionCard>
          <AddedGap slots={slots} slot="icon-links" />

          <EditorSectionCard id="top-destinations" title={data.topDestinations?.title || "Top destinations"} text={<OnPage hash="top-destinations">A row of destination cards just before the film. Each card shows the destination&apos;s own name and first photo.</OnPage>}>
            <Text path={["topDestinations", "title"]} label="Section title" wide maxLength={80} />
            <DestinationCardsPicker path={["topDestinations", "picks"]} destinations={options.destinations} max={MAX_TOP_DESTINATIONS} />
          </EditorSectionCard>
          <AddedGap slots={slots} slot="top-destinations" note={data.showHeroFilm !== false ? "before the film" : undefined} />
          <AddedGap slots={slots} slot="film" note="after the film" hidden={data.showHeroFilm === false} />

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
          <AddedGap slots={slots} slot="about" />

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
          <AddedGap slots={slots} slot="tours" />

          <EditorSectionCard id="day" title={data.dayTours?.title || "Day tours"} text={<OnPage hash="day-tours">The single-activity tours, in their own dark green part.</OnPage>}>
            <Text path={["dayTours", "title"]} label="Section title" wide />
            <TourPicker path={["dayTours", "tours"]} tours={options.tours} />
          </EditorSectionCard>
          <AddedGap slots={slots} slot="day" />

          <EditorSectionCard id="find" title={data.findBanner?.title || "“Couldn't find” banner"} text={<OnPage hash="find">The dark banner under the day tours. Its button opens the enquiry form.</OnPage>}>
            <Text path={["findBanner", "title"]} label="First line (big)" wide maxLength={80} />
            <Text path={["findBanner", "text"]} label="Second line" wide maxLength={160} />
            <Text path={["findBanner", "button"]} label="Button text" maxLength={30} hint="e.g. “Talk to us”. The button opens the enquiry form." />
          </EditorSectionCard>
          <AddedGap slots={slots} slot="find" />

          {(data.pageRows ?? []).map((row, i) => (
            <Fragment key={row.id || `new-${i}`}>
              <PageRowCard index={i} count={data.pageRows.length} />
              {row.id ? <AddedGap slots={slots} slot={`row-${row.id}`} /> : null}
            </Fragment>
          ))}
          <AddRow />

          <EditorSectionCard id="reviews" title={data.reviews?.title || "Reviews"} text={<OnPage hash="reviews">The reviews band just before “Why choose us”, like the destination pages&apos;: every published review in Admin → Reviews (newest first, with “View more”) and their average. A review of a tour, cab or taxi package shows while that page is published. With no reviews, it is hidden.</OnPage>}>
            <Toggle path={["reviews", "show"]} label="Show the reviews" hint="Off: the band is left out of the home page. The reviews themselves are added and edited in Admin → Reviews." />
            {data.reviews?.show !== false ? <Text path={["reviews", "title"]} label="Section title" wide maxLength={80} /> : null}
          </EditorSectionCard>
          <AddedGap slots={slots} slot="reviews" />

          <EditorSectionCard id="why" title={data.why?.title || "Why choose us"} text={<OnPage hash="why">The reasons just above Our Cab Services, the same section the destination pages have. With no reasons, it is hidden.</OnPage>}>
            <Text path={["why", "title"]} label="Section title" wide maxLength={80} />
            <List path={["why", "reasons"]} label="Reasons" make={() => ({ title: "", text: "" })} addLabel="Add reason" max={8} title={(w: { title: string }) => w.title || "New reason"}>
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Heading" wide maxLength={80} />
                  <LongText path={[...p, "text"]} label="Text" rows={2} />
                </>
              )}
            </List>
          </EditorSectionCard>
          <AddedGap slots={slots} slot="why" />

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
          <AddedGap slots={slots} slot="cabs" />

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show for the home page.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={200} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={500} hint="About 160 characters show." />
            <SharePhotoField path={["seo", "image"]} fallback="it uses the site's default share photo (Admin → Site settings)" />
          </EditorSectionCard>

          <EditorSectionCard id="taxi-links" title="Our Taxi Service" text="The row of taxi links just above the footer. Its title and links are the same on every page: Admin → Site settings → Our Taxi Service.">
            <Toggle path={["taxiLinks"]} label="Show “Our Taxi Service” at the bottom of this page" fallback />
          </EditorSectionCard>
        </>
        );
      }}
    </ContentEditor>
    </LinkPagesProvider>
  );
}

type PageRow = HomeSettings["pageRows"][number];

/**
 * One photo-card row ("Our Camping Tours"): its title, moving and removing it, and its cards,
 * each picked by page search with the filters (client request, 19 Dec 2026). A card shows
 * the page's own title and photo unless it is given its own.
 */
function PageRowCard({ index, count }: { index: number; count: number }) {
  const { data, set, disabled } = useEditor();
  const confirm = useConfirm();
  const pages = useLinkPages();
  const row = (getAt(data, ["pageRows", index]) as PageRow | undefined) ?? { id: "", title: "", order: [] };
  const cardTitle = (pick: HomeRowPick) => pick.title || pages.find((p) => p.href === pick.href)?.title || pick.href || "New card";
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
      text: "It and its cards leave the home page when you save.",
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
          <OnPage hash={`row-${row.id}`}>A row of photo cards. Pick the page each card opens: a tour, a destination, a guide, anything on the site. A card whose page isn&apos;t live is hidden.</OnPage>
        ) : (
          "A new row of photo cards. Pick the page each card opens: a tour, a destination, a guide, anything on the site."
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
      <List
        path={["pageRows", index, "picks"]}
        label="Cards, in order"
        hint="With no cards, the row stays hidden."
        make={(): HomeRowPick => ({ href: "" as HomeRowPick["href"] })}
        max={40}
        addLabel="Add card"
        title={cardTitle}
      >
        {(p) => (
          <>
            <PageLinkPicker path={[...p, "href"]} label="Opens" />
            <Optional path={[...p, "title"]} label="Use its own title on the card" make={() => ""}>
              <Text path={[...p, "title"]} label="Card title" wide maxLength={80} hint="Instead of the page's title, e.g. a shorter one." />
            </Optional>
            <Optional path={[...p, "image"]} label="Use its own photo on the card" make={() => ({ src: "", alt: "" })}>
              <ImageFields path={[...p, "image"]} label="Card photo" />
            </Optional>
          </>
        )}
      </List>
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
        onClick={() => set(["pageRows"], (rows: PageRow[] = []) => [...rows, { id: "", title: "", order: [], picks: [] }])}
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
