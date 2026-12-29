"use client";

/**
 * A writing box with a small toolbar: bold, link, bullet and numbered lists, undo (client
 * request, 29 Dec 2026; the text was typed with **marks** before). A link's page is found by
 * search. Pasted text keeps only what the website can draw. Needs LinkPagesProvider.
 *
 * It keeps its own copy while someone types and takes a new one only when the form's value
 * changed some other way (a section moved, a save).
 */
import { EditorContent, Node, useEditor as useTiptap, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { PageSearchBox, useLinkPages } from "@/features/links/components/page-link-picker";
import { blocksToDoc, docToBlocks, type DocNode, type TextBlock } from "../article-text";
import { linkAddress, type Run } from "../inline-runs";
import { fieldId, getAt, pathKey, useEditor, type Path } from "./form-kit";
import { inputClass, labelClass, secondaryButton } from "./ui";

const WRITING =
  "px-4 py-3 text-[1rem] leading-relaxed outline-none [&>*+*]:mt-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li+li]:mt-1 " +
  "[&_a]:text-river [&_a]:underline [&_a]:decoration-mandarin [&_a]:underline-offset-4";

/** One line of text per item: the website has no lists inside lists. */
const PlainListItem = Node.create({
  name: "listItem",
  content: "paragraph",
  defining: true,
  parseHTML: () => [{ tag: "li" }],
  renderHTML: () => ["li", 0],
  addKeyboardShortcuts() {
    return { Enter: () => this.editor.commands.splitListItem(this.name) };
  },
});
const OneParagraph = Node.create({ name: "doc", topNode: true, content: "paragraph" });

const kit = (oneParagraph: boolean) => [
  StarterKit.configure({
    heading: false,
    blockquote: false,
    horizontalRule: false,
    code: false,
    codeBlock: false,
    italic: false,
    strike: false,
    underline: false,
    hardBreak: false,
    listItem: false,
    trailingNode: false,
    link: { openOnClick: false, autolink: false, defaultProtocol: "https" },
    ...(oneParagraph && { document: false as const, bulletList: false as const, orderedList: false as const, listKeymap: false as const }),
  }),
  ...(oneParagraph ? [OneParagraph] : [PlainListItem]),
];

export function RichText({
  id,
  label,
  blocks,
  onChange,
  oneParagraph = false,
  error,
}: {
  id: string;
  label: string;
  blocks: TextBlock[];
  onChange: (next: TextBlock[]) => void;
  /** Only one paragraph, no lists (an FAQ's answer). */
  oneParagraph?: boolean;
  error?: string;
}) {
  const { disabled } = useEditor();
  const [extensions] = useState(() => kit(oneParagraph));
  // Written the box's own way, so a save that only reorders the stored data isn't a new text.
  const value = JSON.stringify(docToBlocks(blocksToDoc(blocks)));
  // The value this box last gave or took.
  const own = useRef(value);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  const editor = useTiptap({
    immediatelyRender: false,
    editable: !disabled,
    extensions,
    content: blocksToDoc(blocks),
    editorProps: { attributes: { class: `${WRITING} ${oneParagraph ? "min-h-20" : "min-h-28"}`, "aria-label": label, role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => {
      const next = docToBlocks(e.getJSON() as DocNode);
      const json = JSON.stringify(next);
      // Only an empty line was added: nothing to save yet.
      if (json === own.current) return;
      own.current = json;
      change.current(next);
    },
  });

  useEffect(() => {
    if (!editor || value === own.current) return;
    own.current = value;
    editor.commands.setContent(blocksToDoc(JSON.parse(value) as TextBlock[]), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    if (editor && editor.isEditable === disabled) editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  return (
    <div id={id} tabIndex={-1} className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
      <p className={labelClass}>{label}</p>
      <div className={`rounded-xl border bg-white ${error ? "border-alert/60" : "border-ink/15 focus-within:border-river"}`}>
        {editor && !disabled ? <Toolbar id={id} editor={editor} lists={!oneParagraph} /> : null}
        {editor ? <EditorContent editor={editor} /> : <p className="px-4 py-3 text-moss">Loading…</p>}
      </div>
      {error ? <p className="text-[0.85rem] text-alert">{error}</p> : null}
    </div>
  );
}

/** One paragraph of text (runs) at `path`. */
export function RichParagraph({ path, label }: { path: Path; label: string }) {
  const { data, set, errors } = useEditor();
  const runs = (getAt(data, path) as Run[] | undefined) ?? [];
  const key = pathKey(path);
  const error = Object.entries(errors).find(([k]) => k === key || k.startsWith(`${key}.`))?.[1];
  return (
    <RichText
      id={fieldId(path)}
      label={label}
      oneParagraph
      blocks={[{ type: "p", content: runs }]}
      error={error}
      onChange={([first]) => set(path, first?.type === "p" ? first.content : [])}
    />
  );
}

function Toolbar({ id, editor, lists }: { id: string; editor: Editor; lists: boolean }) {
  const pages = useLinkPages();
  const [linking, setLinking] = useState(false);
  const [typed, setTyped] = useState("");
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      link: e.isActive("link"),
      href: (e.getAttributes("link").href as string | undefined) ?? "",
      bullets: lists && e.isActive("bulletList"),
      numbers: lists && e.isActive("orderedList"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();
  const button = (text: React.ReactNode, title: string, on: boolean, onClick: () => void, off = false) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={on}
      disabled={off}
      // Keep the text selected while the button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`h-8 min-w-8 rounded-lg px-2.5 text-[0.85rem] transition-colors disabled:opacity-35 ${on ? "bg-river text-cloud" : "hover:bg-ink/6"}`}
    >
      {text}
    </button>
  );
  const close = () => {
    setLinking(false);
    setTyped("");
  };
  /** Links the selected words (or the link the cursor is in); with none, adds `words` as the link. */
  const link = (href: string, words: string) => {
    if (!href) return;
    if (editor.state.selection.empty && !state.link) run().insertContent({ type: "text", text: words, marks: [{ type: "link", attrs: { href } }] }).run();
    else run().extendMarkRange("link").setLink({ href }).run();
    close();
  };
  const current = pages.find((p) => p.href === state.href);

  return (
    <>
      <div role="toolbar" aria-label="Text tools" className="flex flex-wrap items-center gap-0.5 border-b border-ink/10 px-2 py-1.5">
        {button(<b>B</b>, "Bold", state.bold, () => run().toggleBold().run())}
        {button("Link", "Link", state.link || linking, () => (linking ? close() : setLinking(true)))}
        {lists ? (
          <>
            {button("• List", "Bullet list", state.bullets, () => run().toggleBulletList().run())}
            {button("1. List", "Numbered list", state.numbers, () => run().toggleOrderedList().run())}
          </>
        ) : null}
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-ink/12" />
        {button("Undo", "Undo", false, () => run().undo().run(), !state.undo)}
        {button("Redo", "Redo", false, () => run().redo().run(), !state.redo)}
      </div>
      {linking ? (
        <div className="flex flex-col gap-3 border-b border-ink/10 bg-fog/50 p-3">
          <p className="text-[0.85rem] text-moss">
            {state.link ? (
              <>
                Opens: <span className="font-medium text-ink">{current?.title ?? state.href}</span>. Pick another page to change it.
              </>
            ) : editor.state.selection.empty ? (
              "No words are selected: the link is added with the page's name. To link your own words, select them first."
            ) : (
              "Pick the page the selected words open."
            )}
          </p>
          <PageSearchBox id={`${id}-link`} label="Find the page to link to" pages={pages} chosen={state.href ? [state.href] : []} focused onEscape={close} onPick={(p) => link(p.href, p.text ?? p.title)} />
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Or a web address, phone number or email"
              value={typed}
              placeholder="Or a web address, phone number or email"
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                // Never submits the form.
                if (e.key === "Enter") {
                  e.preventDefault();
                  link(linkAddress(typed), typed.trim());
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  close();
                }
              }}
              className={`${inputClass()} h-10! max-w-sm px-3 text-[0.92rem]`}
            />
            <button type="button" disabled={!typed.trim()} onClick={() => link(linkAddress(typed), typed.trim())} className={`${secondaryButton} h-10 px-4 text-[0.88rem]`}>
              Use this
            </button>
            {state.link ? (
              <button
                type="button"
                onClick={() => {
                  run().extendMarkRange("link").unsetLink().run();
                  close();
                }}
                className="text-[0.88rem] font-medium text-alert underline underline-offset-4"
              >
                Remove link
              </button>
            ) : null}
            <button type="button" onClick={close} className="ml-auto text-[0.88rem] text-moss underline underline-offset-4 hover:text-ink">
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
