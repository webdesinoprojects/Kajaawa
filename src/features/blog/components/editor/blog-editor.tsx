"use client";

/**
 * One blog post's edit form, in two tabs like the other forms: "Page content" in the
 * order of the post (the top: title, cover photo, date and author; the article; the
 * suggested tours) and "Settings" (address, the card's summary, search engines).
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ITINERARIES_CATEGORY } from "@/content/blog/categories";
import { DESTINATION_POST_PAGE_LABELS, DESTINATION_POST_PAGES, type BlogPost } from "@/content/blog/schema";
import { blogPath } from "@/content/blog/slugs";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { Choices, describedBy, FieldShell, fieldId, getAt, Lines, List, LongText, Optional, PhotoField, SearchChoices, Select, SharePhotoField, Text, useEditor } from "@/features/admin-shell/components/form-kit";
import { dangerButton, errorBox, inputClass } from "@/features/admin-shell/components/ui";
import { checkPost, checkPostDraft } from "../../blog-admin.schema";
import { postGoodToAdd } from "../../post-missing";
import { TourPicker } from "@/features/pages/components/editor/tour-picker";
import { unpublishWarning } from "@/features/pages/components/editor/unpublish-warning";
import type { ApiBody } from "@/server/utils/api-response";
import type { AdminBlogPost } from "../../blog-admin.types";
import { MainDestinationSelect } from "@/features/destinations/components/editor/main-destination-select";
import { BodyEditor } from "./body-editor";
import { LinkPagesProvider } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { makeGaps } from "@/features/sections/components/added-sections-editor";
import { POST_SLOTS } from "../../post-slots";

const API = `${ADMIN_API}/blog/`;

const TABS: readonly EditorTab[] = [
  { id: "page", label: "Page content", text: "Sections in the top-to-bottom order of the post.", href: blogPath },
  { id: "settings", label: "Settings", text: "The address, the post's card on /blog/, and what search engines show." },
];

const SECTIONS: readonly EditorSection[] = [
  { tab: "page", id: "top", title: "Top of the page", roots: ["title", "cover", "author", "publishedOn"] },
  { tab: "page", id: "article", title: "Article", roots: ["body"] },
  { tab: "page", id: "tours", title: "Suggested tours", roots: ["tours"] },
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "where", title: "Where this post shows", roots: ["category", "destinations", "mainDestination", "showOn"] },
  { tab: "settings", id: "plan", title: "Itinerary card", roots: ["plan"] },
  { tab: "settings", id: "card", title: "Card on /blog/", roots: ["summary"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

/** Where staff can add their own sections (30 Dec 2026): under the article, and under the suggested tours. */
const GAPS = makeGaps([{ path: ["added"], slots: POST_SLOTS }]);

const NAMES: Record<string, string> = { cover: "Cover photo", author: "Author", publishedOn: "Date", body: "Article", tours: "Suggested tours", description: "Description", src: "Photo address", alt: "Description", category: "Category", destinations: "Destination", mainDestination: "Main destination", showOn: "Show on", plan: "Day", places: "Places" };

/** Which part of the post each section edits, for the live preview beside the form. */
const LIVE_PREVIEW: LivePreviewConfig<BlogPost> = {
  kind: "blog",
  targets: { top: "top", article: "article", tours: "end" },
  // A new post gets its address when it is added.
  prepare: (post) => (post.slug ? post : { ...post, slug: "new-post" }),
};

/** Today in India, "YYYY-MM-DD". */
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const blank = (): BlogPost => ({
  slug: "",
  title: "",
  summary: "",
  cover: null,
  author: "Kajaawa",
  publishedOn: today(),
  seo: { title: "", description: "" },
  body: { type: "doc", content: [{ type: "paragraph" }] },
  tours: [],
  destinations: [],
  showOn: [...DESTINATION_POST_PAGES],
  plan: [],
  added: [],
});

/** A draft needs only its title, address and date. */
const checkDraft = (data: BlogPost) => {
  const checked = checkPostDraft(data);
  return checked.ok ? null : checked.fields;
};

const check = (data: BlogPost) => {
  const checked = checkPost(data);
  return checked.ok ? null : checked.fields;
};

function DateField() {
  const { data, set, errors, disabled } = useEditor();
  const id = fieldId(["publishedOn"]);
  const hint = "Shown on the post. Newer dates come first on /blog/.";
  return (
    <FieldShell id={id} label="Date" hint={hint} error={errors.publishedOn}>
      <input
        id={id}
        type="date"
        value={(getAt(data, ["publishedOn"]) as string) ?? ""}
        disabled={disabled}
        onChange={(e) => set(["publishedOn"], e.target.value)}
        aria-invalid={Boolean(errors.publishedOn)}
        aria-describedby={describedBy(id, errors.publishedOn, hint)}
        className={inputClass(Boolean(errors.publishedOn))}
      />
    </FieldShell>
  );
}

export function BlogEditor({
  initial,
  canEdit,
  tours,
  categories,
  destinations,
  linkPages,
}: {
  /** null = adding a new post. */
  initial: AdminBlogPost | null;
  canEdit: boolean;
  /** Every tour (drafts marked), for tour cards and suggestions. */
  tours: { value: string; label: string }[];
  /** Admin → Blog categories, in order. */
  categories: { value: string; label: string }[];
  /** Every destination (drafts marked). */
  destinations: { value: string; label: string }[];
  /** Every page an added section can show as a card or open. */
  linkPages: LinkablePage[];
}) {
  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<BlogPost>
      bodyKey="post"
      api={API}
      adminPath={ADMIN_PATHS.blog}
      publicPath={blogPath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.post }}
      blank={blank}
      check={check}
      checkDraft={checkDraft}
      goodToAdd={postGoodToAdd}
      canEdit={canEdit}
      tabs={TABS}
      sections={SECTIONS}
      names={NAMES}
      gaps={GAPS}
      livePreview={LIVE_PREVIEW}
      beforeUnpublish={initial ? () => unpublishWarning(`${API}${initial.id}/links/`) : undefined}
    >
      {({ data, isNew }) => (
        <>
          <EditorSectionCard id="top" title="Top of the page" text="The title over the cover photo, and the line under it: “date · author · X min read”. The reading time is worked out from the article.">
            <Text path={["title"]} label="Title" wide hint="The big heading on the post and the title on its card." />
            <Optional path={["cover"]} label="Has a cover photo" make={() => ({ src: "", alt: "" })} nullable>
              <PhotoField path={["cover", "src"]} altPath={["cover", "alt"]} label="Cover photo" hint="Behind the title, on the card and in link previews." />
              <Text path={["cover", "alt"]} label="Description on this page (optional)" wide hint="Leave empty to use the photo's description from the Gallery. Type here only to say something different on this page." />
            </Optional>
            <DateField />
            <Text path={["author"]} label="Author" hint="The name shown on the post." />
          </EditorSectionCard>

          <EditorSectionCard id="article" title="Article">
            <BodyEditor path={["body"]} tours={tours} label="Article" />
          </EditorSectionCard>

          <EditorSectionCard id="tours" title="Suggested tours" text="Shown under the post. With none chosen, the first tours of the tour list are shown.">
            <TourPicker path={["tours"]} tours={tours} />
          </EditorSectionCard>

          <EditorSectionCard id="address" title="Page address" text="Not shown on the post.">
            {isNew ? (
              <Text path={["slug"]} label="Address" wide hint="The end of the page address: /blog/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono break-all text-ink">/blog/{data.slug}/</span> (fixed)
              </p>
            )}
          </EditorSectionCard>

          <EditorSectionCard id="where" title="Where this post shows" text="Not shown on the post itself.">
            <Select
              path={["category"]}
              label="Category"
              optional
              emptyLabel="No category"
              options={
                data.category && !categories.some((c) => c.value === data.category)
                  ? [...categories, { value: data.category, label: `${data.category} (deleted, not used)` }]
                  : categories
              }
              hint="Travel Guides, Travel Itineraries… It puts the post on that category's page and in its breadcrumb (Home › Blog › … › Travel Guides › this post). The list is on Admin → Blog categories."
            />
            <SearchChoices path={["destinations"]} label="Destinations" options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="The places this post is about. It shows on each one's blog page, and a travel guide also shows in their Travel guides row. Type the first letters to find one; draft destinations are marked." />
            <MainDestinationSelect
              destinations={destinations}
              ticked={data.destinations}
              current={data.mainDestination}
              hint="The destination in this post's breadcrumb: Home › Blog › Delhi › Travel Guides › this post. Only ticked destinations can be chosen."
            />
            <Choices
              path={["showOn"]}
              label="Show on these destination pages"
              options={DESTINATION_POST_PAGES.map((page) => ({ value: page, label: DESTINATION_POST_PAGE_LABELS[page] }))}
              hint="On every ticked destination: a Travel Itineraries post shows in the itineraries row of these pages, a Travel Guides post in their travel guides row. None ticked: only on the blog. Other categories don't show on destination pages."
            />
          </EditorSectionCard>

          <EditorSectionCard
            id="plan"
            title="Itinerary card"
            text={
              data.category === ITINERARIES_CATEGORY
                ? "The days on this post's card in the destination pages' itineraries row: each day's heading and its places. The card also shows the cover photo, the title and the short summary, and a “Read full blog” button that opens this post."
                : "Only for Travel Itineraries posts: choose that category above to fill in the days shown on its card."
            }
          >
            {data.category === ITINERARIES_CATEGORY ? (
              <List path={["plan"]} label="Days" make={() => ({ title: "", places: [] as string[] })} addLabel="Add day" title={(d: { title: string }, i) => d.title || `Day ${i + 1}`}>
                {(dp) => (
                  <>
                    <Text path={[...dp, "title"]} label="Day heading" wide maxLength={120} hint="e.g. “Guwahati to Shillong”." />
                    <Lines path={[...dp, "places"]} label="Places" rows={3} hint="One per line, e.g. Umiam Lake. Shown under the heading." />
                  </>
                )}
              </List>
            ) : null}
          </EditorSectionCard>

          <EditorSectionCard id="card" title="Card on /blog/" text="Not shown on the post itself. The card also shows the title, cover photo and date from the Page content tab.">
            <LongText path={["summary"]} label="Short summary" rows={3} maxLength={500} hint="The few lines on the post's card on /blog/. Also what search engines show when the Description below is empty." />
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show. Leave empty to use the title and the summary.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={200} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={500} hint="About 160 characters show." />
            <SharePhotoField path={["seo", "image"]} fallback="it uses the cover photo" />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
    </LinkPagesProvider>
  );
}

/** "Delete this draft", under the edit form. */
export function DeletePost({ id, title }: { id: string; title: string }) {
  return (
    <ConfirmProvider>
      <DeleteButton id={id} title={title} />
    </ConfirmProvider>
  );
}

function DeleteButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!(await confirm({ title: "Delete this draft for good?", text: `“${title}” and its text are removed. This can't be undone.`, confirmLabel: "Delete", danger: true }))) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}${id}/`, { method: "DELETE", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(30_000) });
      const reply = (await res.json()) as ApiBody;
      if (!reply.ok) {
        setError(reply.error.message);
        return setBusy(false);
      }
      router.replace(ADMIN_PATHS.blog);
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" onClick={() => void remove()} disabled={busy} className={dangerButton}>
        Delete draft
      </button>
      {error ? <p className={errorBox}>{error}</p> : null}
    </div>
  );
}
