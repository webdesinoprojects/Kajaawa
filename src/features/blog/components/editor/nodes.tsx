"use client";

/**
 * The two things in the writing area that aren't plain text: a photo with its
 * description and caption, and a tour card. Their saved shape is checked by
 * `blogDocSchema` (src/content/blog/schema.ts).
 */
import Image from "@tiptap/extension-image";
import { GALLERY_PHOTO_ADDRESS } from "@/ui/upload-photos";
import { mergeAttributes, Node, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { inputClass } from "@/features/admin-shell/components/ui";
import { CrossIcon, DepartIcon } from "@/ui/icons";

/** Photos the website can show: from the gallery (our uploads at /wp-content/uploads/…). */
const GALLERY_PHOTO = GALLERY_PHOTO_ADDRESS;

const box = (selected: boolean) => `my-4 rounded-xl border bg-fog/40 p-3 ${selected ? "border-river" : "border-ink/10"}`;

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-8 shrink-0 place-items-center rounded-lg text-moss hover:bg-ink/6 hover:text-alert">
      <CrossIcon />
    </button>
  );
}

function PhotoView({ node, updateAttributes, deleteNode, selected, editor }: NodeViewProps) {
  const { src, alt, caption } = node.attrs as { src: string; alt: string; caption: string };
  const disabled = !editor.isEditable;
  const field = (name: "alt" | "caption", value: string, placeholder: string) => (
    <input
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      maxLength={300}
      disabled={disabled}
      onChange={(e) => updateAttributes({ [name]: e.target.value })}
      className={`${inputClass()} h-10 text-[0.9rem]`}
    />
  );
  return (
    <NodeViewWrapper className={box(selected)} contentEditable={false}>
      <div className="flex items-start gap-2">
        {/* The stored photo itself: this is only the writing area. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} data-drag-handle="" className="mx-auto max-h-72 w-full min-w-0 cursor-grab rounded-lg object-cover" />
        {disabled ? null : <RemoveButton label="Remove this photo" onClick={deleteNode} />}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {field("caption", caption, "Caption (shown under the photo)")}
        {field("alt", alt, "Description (empty = the Gallery's)")}
      </div>
    </NodeViewWrapper>
  );
}

export const PhotoNode = Image.extend({
  addAttributes() {
    return { src: { default: null }, alt: { default: "" }, caption: { default: "" } };
  },
  // Pasted photos from other websites are left out: the site can't show them.
  parseHTML() {
    return [{ tag: "img[src]", getAttrs: (el) => (GALLERY_PHOTO.test((el as HTMLElement).getAttribute("src") ?? "") ? null : false) }];
  },
  // No "![alt](address)" typing shortcut: photos come from the gallery.
  addInputRules() {
    return [];
  },
  addNodeView() {
    return ReactNodeViewRenderer(PhotoView);
  },
});

type TourOptions = { tours: readonly { value: string; label: string }[] };

function TourCardView({ node, deleteNode, selected, editor, extension }: NodeViewProps) {
  const slug = node.attrs.slug as string;
  const label = (extension.options as TourOptions).tours.find((t) => t.value === slug)?.label ?? `${slug} (not found)`;
  return (
    <NodeViewWrapper className={`${box(selected)} flex items-center gap-3`} contentEditable={false} data-drag-handle="">
      <DepartIcon className="shrink-0 text-xl text-mandarin" />
      <p className="min-w-0 flex-1 cursor-grab">
        <span className="block text-[0.78rem] text-moss">Tour card</span>
        <span className="block truncate font-medium">{label}</span>
      </p>
      {editor.isEditable ? <RemoveButton label="Remove this tour card" onClick={deleteNode} /> : null}
    </NodeViewWrapper>
  );
}

export const TourCardNode = Node.create<TourOptions>({
  name: "tourCard",
  group: "block",
  atom: true,
  draggable: true,
  addOptions() {
    return { tours: [] };
  },
  addAttributes() {
    return {
      slug: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-tour-card"),
        renderHTML: (attrs) => ({ "data-tour-card": attrs.slug as string }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-tour-card]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ReactNodeViewRenderer(TourCardView);
  },
});
