import "server-only";
import { siteConfig } from "@/config/site";
import { blogPath } from "@/content/blog/slugs";
import { listBlogCards } from "@/features/blog/server/blog.service";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** RSS 2.0, the same channel the old WordPress feed had ("Kajaawa" / "Enjoy Travel"). */
export async function rss(kind: "posts" | "comments") {
  const self = `${siteConfig.url}${kind === "posts" ? "/feed/" : "/comments/feed/"}`;
  const items =
    kind === "posts"
      ? (await listBlogCards()).map((post) => {
          const link = `${siteConfig.url}${blogPath(post.slug)}`;
          const date = new Date(`${post.publishedOn}T00:00:00+05:30`).toUTCString();
          return `<item><title>${esc(post.title)}</title><link>${link}</link><guid>${link}</guid><pubDate>${date}</pubDate><dc:creator>${esc(post.author)}</dc:creator><description>${esc(post.summary)}</description></item>`;
        })
      : [];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
<title>${kind === "posts" ? "Kajaawa" : "Comments for Kajaawa"}</title>
<atom:link href="${self}" rel="self" type="application/rss+xml" />
<link>${siteConfig.url}/</link>
<description>Enjoy Travel</description>
<language>en-US</language>
${items.join("\n")}
</channel></rss>
`;
  return new Response(body, { headers: { "content-type": "application/rss+xml; charset=UTF-8" } });
}
