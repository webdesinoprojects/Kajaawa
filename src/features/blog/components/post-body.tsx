import { BlurImage as Image } from "@/ui/blur-image";
import type { BlogCell, BlogDoc, BlogInline, BlogNode } from "@/content/blog/schema";
import { resolveSitePath } from "@/content/routes";
import { tourSlugFromHref } from "@/content/tours/slugs";
import { hiddenPagePaths, PROSE, WIDE } from "@/features/pages/components/legacy-page-view";
import { TourCard } from "@/features/tours/components/tour-card";
import { liveTourCardsBySlug, type TourListCard } from "@/features/tours/server/tours.service";
import { PhotoCaption } from "@/ui/photo-text";

/**
 * Draws the Word-style editor's content (blog posts, the company and legal pages) in
 * the site's own design. Server component. As on the other pages, a line that is only a link to something
 * unpublished is left out (decision 10.3), and so is the card of an unpublished tour.
 */
/** `tableWidth`: wider than the text on the blog; Admin → Pages bodies pass the text's width. */
export async function PostBody({ doc, tableWidth = WIDE }: { doc: BlogDoc; tableWidth?: string }) {
  const [tours, hidden] = await Promise.all([liveTourCardsBySlug(), hiddenPagePaths()]);
  const gone = (href: string) => {
    const slug = tourSlugFromHref(href);
    return slug ? !tours.has(slug) : hidden.has(href);
  };
  return <Nodes nodes={doc.content} context={{ tours, gone, tableWidth }} />;
}

type Context = { tours: Map<string, TourListCard>; gone: (href: string) => boolean; tableWidth: string };

function Nodes({ nodes, context, nested }: { nodes: BlogNode[]; context: Context; nested?: boolean }) {
  return nodes.map((node, i) => <Node key={i} node={node} context={context} nested={nested} />);
}

const TEXT = "text-[1.0625rem] leading-relaxed text-moss";

function Node({ node, context, nested }: { node: BlogNode; context: Context; nested?: boolean }) {
  // Inside a list, quote or table cell the surrounding element sets the width.
  const width = nested ? "" : PROSE;
  switch (node.type) {
    case "paragraph": {
      const runs = node.content ?? [];
      if (!runs.length) return null;
      if (isOnlyGoneLinks(runs, context.gone)) return null;
      return (
        <p className={`${width} ${TEXT}`}>
          <Runs runs={runs} />
        </p>
      );
    }
    case "heading": {
      const { level } = node.attrs;
      const Tag = `h${level}` as const;
      const style =
        level === 2
          ? "mt-10 font-display text-title font-semibold tracking-[-0.02em] first:mt-0"
          : level === 3
            ? "mt-4 font-display text-[1.4rem] leading-tight font-semibold tracking-[-0.01em]"
            : "mt-2 font-display text-[1.2rem] font-semibold";
      return (
        <Tag className={`${width} ${style}`}>
          <Runs runs={node.content ?? []} />
        </Tag>
      );
    }
    case "bulletList":
    case "orderedList": {
      const ordered = node.type === "orderedList";
      const List = ordered ? "ol" : "ul";
      // An item that is only a link to something unpublished goes, and so does a list left empty.
      const items = node.content.filter((item) => !item.content.every((n) => n.type === "paragraph" && isOnlyGoneLinks(n.content ?? [], context.gone)));
      if (!items.length) return null;
      return (
        <List className={`${width} flex flex-col gap-2.5`}>
          {items.map((item, i) => (
            <li key={i} className={`flex gap-3 ${TEXT}`}>
              {ordered ? (
                <span className="mt-0.5 font-mono text-[0.85rem] text-mandarin tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              ) : (
                <span aria-hidden="true" className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-mandarin" />
              )}
              <div className="flex min-w-0 flex-col gap-2.5">
                <Nodes nodes={item.content} context={context} nested />
              </div>
            </li>
          ))}
        </List>
      );
    }
    case "blockquote":
      return (
        <blockquote className={`${width} flex flex-col gap-3 rounded-xl bg-cloud px-5 py-4 font-display text-[1.15rem] [&_p]:text-ink`}>
          <Nodes nodes={node.content} context={context} nested />
        </blockquote>
      );
    case "horizontalRule":
      return <hr className={`${width} my-4 border-ink/10`} />;
    case "image":
      return (
        <figure className={`${width} flex flex-col gap-3`}>
          <div className="relative aspect-[16/10] overflow-clip rounded-xl bg-river">
            <Image src={node.attrs.src} alt={node.attrs.alt} fill sizes="(min-width: 760px) 736px, 100vw" className="object-cover" />
          </div>
          <PhotoCaption src={node.attrs.src} caption={node.attrs.caption} className="text-[0.88rem] text-moss" />
        </figure>
      );
    case "tourCard": {
      const card = context.tours.get(node.attrs.slug);
      if (!card) return null;
      return (
        <div className={`${width} flex`}>
          <div className="w-full max-w-[18rem]">
            <TourCard
              layout="grid"
              sizes="288px"
              tour={{
                title: card.title,
                href: resolveSitePath(card.href),
                image: card.image,
                ...(card.duration && { duration: card.duration }),
                ...(card.price && { price: card.price.amount, priceLabel: card.price.label, priceUnit: card.price.unit }),
              priceOnRequest: !card.price,
              }}
            />
          </div>
        </div>
      );
    }
    case "table": {
      const cell = (c: BlogCell, i: number) => {
        const Tag = c.type === "tableHeader" ? "th" : "td";
        return (
          <Tag
            key={i}
            colSpan={c.attrs?.colspan}
            rowSpan={c.attrs?.rowspan}
            className={`px-4 py-3 text-left align-top text-[0.95rem] ${c.type === "tableHeader" ? "bg-mandarin/15 font-semibold text-river-deep" : ""}`}
          >
            <Nodes nodes={c.content} context={context} nested />
          </Tag>
        );
      };
      return (
        <div className={`${nested ? "" : context.tableWidth} scrollbar-none overflow-x-auto rounded-xl border border-ink/10`}>
          <table className="w-full border-collapse [&_p]:text-[0.95rem]">
            <tbody>
              {node.content.map((row, r) => (
                <tr key={r} className="border-t border-ink/10 first:border-t-0">
                  {row.content.map(cell)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }
}

function isOnlyGoneLinks(runs: BlogInline[], gone: Context["gone"]): boolean {
  const words = runs.flatMap((r) => (r.type === "text" && r.text.trim() ? [r] : []));
  return words.length > 0 && words.every((r) => r.marks?.some((m) => m.type === "link" && gone(m.attrs.href)));
}

function Runs({ runs }: { runs: BlogInline[] }) {
  return runs.map((run, i) => {
    if (run.type === "hardBreak") return <br key={i} />;
    let out: React.ReactNode = run.text;
    if (run.marks?.some((m) => m.type === "italic")) out = <em>{out}</em>;
    if (run.marks?.some((m) => m.type === "bold")) out = <strong className="font-semibold text-ink">{out}</strong>;
    const link = run.marks?.find((m) => m.type === "link");
    if (!link) return <span key={i}>{out}</span>;
    const { href } = link.attrs;
    const external = /^https?:/.test(href);
    return (
      <a
        key={i}
        href={href.startsWith("/") ? resolveSitePath(href) : href}
        {...(external && { target: "_blank", rel: "noopener noreferrer nofollow" })}
        className="text-river underline decoration-mandarin decoration-2 underline-offset-4 hover:text-ink"
      >
        {out}
      </a>
    );
  });
}
