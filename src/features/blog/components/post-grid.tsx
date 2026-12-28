/**
 * The blog's lists: the post cards (on /blog/ and every category and destination page),
 * the plain links to categories or destinations with how many posts each has, and the
 * /blog/ page's panel of both.
 */
import Link from "next/link";
import { blogPath } from "@/content/blog/slugs";
import { formatBlogDate } from "@/features/blog/format";
import type { BlogCard } from "@/features/blog/server/blog.service";
import { RippleTile } from "@/features/tours/components/tour-card";
import { BlurImage as Image } from "@/ui/blur-image";

export function PostGrid({ posts, className = "" }: { posts: readonly BlogCard[]; className?: string }) {
  return (
    <ul className={`grid gap-x-5 gap-y-10 py-6 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
      {posts.map((post) => (
        <li key={post.slug} className="flex">
          <PostCard post={post} />
        </li>
      ))}
    </ul>
  );
}

/** One post's card: cover, date and reading time, title (the link), summary. */
export function PostCard({ post, sizes = "(min-width: 1024px) 380px, (min-width: 640px) 45vw, 92vw", heading: Heading = "h2" }: { post: BlogCard; sizes?: string; heading?: "h2" | "h3" }) {
  return (
    <article className="group relative flex w-full flex-col gap-3">
      <div className="relative aspect-[16/10] overflow-clip rounded-xl bg-river">
        {post.cover ? (
          <Image src={post.cover.src} alt="" fill sizes={sizes} className="object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.02]" />
        ) : (
          <RippleTile />
        )}
      </div>
      <p className="label text-moss">
        {formatBlogDate(post.publishedOn)} · {post.minutes} min read
      </p>
      <Heading className="line-clamp-2 font-display text-[1.3rem] leading-snug font-semibold tracking-[-0.01em] sm:min-h-[2lh]">
        <Link href={blogPath(post.slug)} className="after:absolute after:inset-0">
          {post.title}
        </Link>
      </Heading>
      <p className="line-clamp-3 text-[0.95rem] leading-relaxed text-moss">{post.summary}</p>
    </article>
  );
}

/** Categories or destinations, each with its post count: "Travel Guides · 4 posts". */
export function BlogLinks({ items, label }: { items: readonly { label: string; href: string; count: number }[]; label: string }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-3">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 px-5 font-semibold transition-colors hover:border-ink"
            >
              {item.label}
              <span className="text-[0.85rem] font-normal text-moss">
                {item.count} {item.count === 1 ? "post" : "posts"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

type BrowseGroup = { title: string; allHref: string; items: readonly { label: string; href: string; count: number }[] };

/**
 * The white panel under the /blog/ photo (28 Dec 2026): the categories and the destinations
 * side by side, one above the other on a phone. A group without posts is left out.
 */
export function BlogBrowse({ groups }: { groups: readonly BrowseGroup[] }) {
  const shown = groups.filter((g) => g.items.length);
  if (!shown.length) return null;
  return (
    <div className="flex flex-col divide-y divide-ink/10 rounded-2xl border border-ink/10 bg-white md:flex-row md:divide-x md:divide-y-0">
      {shown.map((g) => (
        <nav key={g.allHref} aria-label={g.title} className="flex-1 p-5 md:px-8 md:py-7">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-[1.3rem] leading-snug font-semibold tracking-[-0.01em]">{g.title}</h2>
            <Link href={g.allHref} aria-label={`${g.title}: view all`} className="shrink-0 py-2 text-[0.9rem] font-semibold text-river underline underline-offset-4 transition-colors hover:text-ink">
              View all
            </Link>
          </div>
          <ul className="mt-3 flex flex-wrap gap-2.5">
            {g.items.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="inline-flex min-h-11 items-center gap-2.5 rounded-full bg-river py-1.5 pr-2 pl-5 font-semibold text-cloud transition-colors hover:bg-river-deep">
                  {item.label}
                  <span className="grid h-7 min-w-7 place-items-center rounded-full bg-white/15 px-2 text-[0.85rem]">
                    {item.count}
                    <span className="sr-only">{item.count === 1 ? " post" : " posts"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </div>
  );
}
