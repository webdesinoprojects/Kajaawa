"use client";

/**
 * The Word-style writing area (Tiptap): headings, bold, italic, links, lists, quotes,
 * tables, photos with captions, and tour cards. It writes the structured content
 * `blogDocSchema` checks straight into the form at `path`, so Save, "Unsaved changes"
 * and errors work as for every other field.
 *
 * Only what the website can draw is switched on (no underline, code or colours), and
 * pasted text keeps only that.
 */
import { TableKit } from "@tiptap/extension-table";
import { EditorContent, useEditor as useTiptap, useEditorState, type Content, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { fieldId, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { PhotoButtons } from "@/features/media/components/photo-buttons";
import { PhotoNode, TourCardNode } from "./nodes";

type Option = { value: string; label: string };

/** How the text looks while writing (the website has its own styles). */
const WRITING =
  "min-h-80 px-4 py-4 text-[1.02rem] leading-relaxed outline-none [&>*+*]:mt-3 " +
  "[&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-[1.6rem] [&_h2]:leading-tight [&_h2]:font-semibold " +
  "[&_h3]:mt-5 [&_h3]:font-display [&_h3]:text-[1.3rem] [&_h3]:font-semibold [&_h4]:font-display [&_h4]:text-[1.1rem] [&_h4]:font-semibold " +
  "[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li+li]:mt-1 " +
  "[&_a]:text-river [&_a]:underline [&_a]:decoration-mandarin [&_a]:underline-offset-4 " +
  "[&_blockquote]:rounded-xl [&_blockquote]:bg-cloud [&_blockquote]:px-5 [&_blockquote]:py-3 [&_hr]:my-6 [&_hr]:border-ink/15 " +
  "[&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_td]:border [&_td]:border-ink/15 [&_td]:p-2 [&_td]:align-top [&_th]:border [&_th]:border-ink/15 [&_th]:bg-cloud [&_th]:p-2 [&_th]:text-left [&_th]:align-top " +
  "[&_.selectedCell]:bg-river/10";

export function BodyEditor({ path, tours, label }: { path: Path; tours: readonly Option[]; label: string }) {
  const { data, set, errors, disabled } = useEditor();
  const id = fieldId(path);
  const error = errors[pathKey(path)] ?? Object.entries(errors).find(([k]) => k.startsWith(`${pathKey(path)}.`))?.[1];

  // The writing area keeps its own copy; it calls whatever `set` is current.
  const save = useRef(set);
  useEffect(() => {
    save.current = set;
  });

  const editor = useTiptap({
    // Drawn in the browser only: the server has no document to build it in.
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        code: false,
        codeBlock: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, defaultProtocol: "https" },
      }),
      TableKit.configure({ table: { resizable: false } }),
      PhotoNode,
      TourCardNode.configure({ tours }),
    ],
    content: getAt(data, path) as Content,
    editorProps: { attributes: { class: WRITING, "aria-label": label, role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => save.current(path, editor.getJSON()),
  });

  useEffect(() => {
    // `false`: switching Save on or off is not a change to the text.
    if (editor && editor.isEditable === disabled) editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  return (
    <div id={id} tabIndex={-1} className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
      <div className={`rounded-xl border bg-white ${error ? "border-alert/60" : "border-ink/15 focus-within:border-river"}`}>
        {editor && !disabled ? <Toolbar editor={editor} tours={tours} /> : null}
        {editor ? <EditorContent editor={editor} /> : <p className="px-4 py-4 text-moss">Loading the editor…</p>}
      </div>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : null}
    </div>
  );
}

const tool = (on: boolean) => `h-9 min-w-9 rounded-lg px-2.5 text-[0.88rem] transition-colors disabled:opacity-35 ${on ? "bg-river text-cloud" : "hover:bg-ink/6"}`;

function Toolbar({ editor, tours }: { editor: Editor; tours: readonly Option[] }) {
  const [linking, setLinking] = useState<string | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      style: e.isActive("heading", { level: 2 }) ? "2" : e.isActive("heading", { level: 3 }) ? "3" : e.isActive("heading", { level: 4 }) ? "4" : "p",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      link: e.isActive("link"),
      href: (e.getAttributes("link").href as string | undefined) ?? "",
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      table: e.isActive("table"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });

  const run = () => editor.chain().focus();
  const button = (text: React.ReactNode, title: string, on: boolean, onClick: () => void, off?: boolean) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={on}
      disabled={off}
      // Keep the text selected while the button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={tool(on)}
    >
      {text}
    </button>
  );

  function applyLink() {
    const typed = (linking ?? "").trim();
    setLinking(null);
    if (!typed) return void run().extendMarkRange("link").unsetLink().run();
    // "www.example.com" means a website; "/page/" a page of this site.
    const href = /^(\/|#|https?:\/\/|mailto:|tel:)/i.test(typed) ? typed : `https://${typed}`;
    if (editor.state.selection.empty && !state.link) {
      run().insertContent({ type: "text", text: typed, marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      run().extendMarkRange("link").setLink({ href }).run();
    }
  }

  const group = "flex flex-wrap items-center gap-0.5";

  return (
    // Stays under the admin header and the Save bar while a long post scrolls.
    <div role="toolbar" aria-label="Formatting" className="z-10 flex flex-col gap-2 rounded-t-xl border-b border-ink/10 bg-fog px-2 py-2 sm:sticky sm:top-[8.25rem]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <select
          aria-label="Text style"
          value={state.style}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "p") run().setParagraph().run();
            else run().setHeading({ level: Number(v) as 2 | 3 | 4 }).run();
          }}
          className="h-9 rounded-lg border border-ink/15 bg-white px-2 text-[0.88rem]"
        >
          <option value="p">Normal text</option>
          <option value="2">Heading</option>
          <option value="3">Subheading</option>
          <option value="4">Small heading</option>
        </select>
        <div className={group}>
          {button(<strong>B</strong>, "Bold", state.bold, () => run().toggleBold().run())}
          {button(<em>I</em>, "Italic", state.italic, () => run().toggleItalic().run())}
          {button("Link", "Add or change a link", state.link || linking !== null, () => setLinking(linking === null ? state.href : null))}
        </div>
        <div className={group}>
          {button("• List", "Bulleted list", state.bulletList, () => run().toggleBulletList().run())}
          {button("1. List", "Numbered list", state.orderedList, () => run().toggleOrderedList().run())}
          {button("Quote", "Quote", state.quote, () => run().toggleBlockquote().run())}
          {button("Line", "Dividing line", false, () => run().setHorizontalRule().run())}
          {button("Table", "Add a table", state.table, () => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), state.table)}
        </div>
        <div className={group}>
          {button("Undo", "Undo", false, () => run().undo().run(), !state.undo)}
          {button("Redo", "Redo", false, () => run().redo().run(), !state.redo)}
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-2">
        <PhotoButtons onPick={(photo) => run().insertContent({ type: "image", attrs: { src: photo.url, alt: photo.alt, caption: "" } }).run()} />
        <select
          aria-label="Add a tour card"
          value=""
          onChange={(e) => {
            if (e.target.value) run().insertContent({ type: "tourCard", attrs: { slug: e.target.value } }).run();
          }}
          className="h-10 max-w-[16rem] rounded-xl border border-ink/15 bg-white px-3 text-[0.9rem] font-semibold"
        >
          <option value="">+ Tour card…</option>
          {tours.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {state.table ? (
        <div className={group}>
          <span className="pr-1 text-[0.82rem] text-moss">Table:</span>
          {button("Add row", "Add a row below", false, () => run().addRowAfter().run())}
          {button("Add column", "Add a column to the right", false, () => run().addColumnAfter().run())}
          {button("Remove row", "Remove this row", false, () => run().deleteRow().run())}
          {button("Remove column", "Remove this column", false, () => run().deleteColumn().run())}
          {button("Remove table", "Remove the table", false, () => run().deleteTable().run())}
        </div>
      ) : null}

      {linking !== null ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            autoFocus
            aria-label="Link address"
            placeholder="/shillong-tour-packages/ or https://…"
            value={linking}
            maxLength={500}
            onChange={(e) => setLinking(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
              if (e.key === "Escape") setLinking(null);
            }}
            className={`${inputClass()} h-10 min-w-0 flex-1 text-[0.9rem]`}
          />
          <button type="button" onClick={applyLink} className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}>
            {linking.trim() ? "Set link" : "Remove link"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
