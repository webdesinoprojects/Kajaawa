"use client";

/**
 * One blog post's edit form, in two tabs like the other forms: "Page content" in the
 * order of the post (the top: title, cover photo, date and author; the article; the
 * suggested tours) and "Settings" (address, the card's summary, search engines).
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { blogPostSchema, type BlogPost } from "@/content/blog/schema";
import { blogPath } from "@/content/blog/slugs";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { describedBy, FieldShell, fieldId, getAt, LongText, Optional, PhotoField, Text, useEditor } from "@/features/admin-shell/components/form-kit";
import { dangerButton, errorBox, inputClass } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { TourPicker } from "@/features/pages/components/editor/tour-picker";
import { unpublishWarning } from "@/features/pages/components/editor/unpublish-warning";
import type { ApiBody } from "@/server/utils/api-response";
import type { AdminBlogPost } from "../../blog-admin.types";
import { BodyEditor } from "./body-editor";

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
  { tab: "settings", id: "card", title: "Card on /blog/", roots: ["summary"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

const NAMES: Record<string, string> = { cover: "Cover photo", author: "Author", publishedOn: "Date", body: "Article", tours: "Suggested tours", description: "Description" };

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
});

const check = (data: BlogPost) => {
  const parsed = blogPostSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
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
}: {
  /** null = adding a new post. */
  initial: AdminBlogPost | null;
  canEdit: boolean;
  /** Every tour (drafts marked), for tour cards and suggestions. */
  tours: { value: string; label: string }[];
}) {
  return (
    <ContentEditor<BlogPost>
      bodyKey="post"
      api={API}
      adminPath={ADMIN_PATHS.blog}
      publicPath={blogPath}
      previewPath={(id) => `${ADMIN_PATHS.blogPreview}${id}/`}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.post }}
      blank={blank}
      check={check}
      canEdit={canEdit}
      tabs={TABS}
      sections={SECTIONS}
      names={NAMES}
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

          <EditorSectionCard id="card" title="Card on /blog/" text="Not shown on the post itself. The card also shows the title, cover photo and date from the Page content tab.">
            <LongText path={["summary"]} label="Short summary" rows={3} maxLength={500} hint="The few lines on the post's card on /blog/. Also what search engines show when the Description below is empty." />
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show. Leave empty to use the title and the summary.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={200} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={500} hint="About 160 characters show." />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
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
