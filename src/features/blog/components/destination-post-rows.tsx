/**
 * A destination page's itineraries and travel guides rows (16 Dec 2026), filled from the
 * blog: the Travel Itineraries and Travel Guides posts that tick this destination and this
 * page (Admin → Blog → Settings), in the order arranged in the destination's editor (new
 * ones first). Itineraries show their day plan and a "Read full blog" button; guides are
 * post cards. A row with no posts is left out.
 */
import type { DestinationPostPage } from "@/content/blog/schema";
import { blogPath } from "@/content/blog/slugs";
import type { Destination } from "@/content/destinations/schema";
import type { BlogCard } from "@/features/blog/server/blog.service";
import { destinationPostRows } from "@/features/blog/server/blog-lists";
import { arrange } from "@/features/destinations/arrange";
import { ItineraryCard } from "@/features/destinations/components/hub-sections";
import { postRowTitles } from "@/features/destinations/post-rows";
import { Rail } from "@/ui/rail";
import { PostCard } from "./post-grid";

/** Posts in the arranged order: by address, unarranged (new) ones first, newest first. */
export const arrangePosts = (posts: BlogCard[], order: readonly string[]) =>
  arrange(
    posts.map((post) => ({ key: post.slug, createdAt: post.publishedOn, post })),
    order,
  ).map((i) => i.post);

export async function DestinationPostRows({
  destination,
  page,
  className = "pt-12 md:pt-16",
}: {
  destination: Pick<Destination, "slug" | "name" | "postRows" | "attractionsPage">;
  page: DestinationPostPage;
  /** Space above each row, as the page spaces its sections. */
  className?: string;
}) {
  const found = await destinationPostRows(destination.slug, page);
  const order = destination.postRows[page];
  const titles = postRowTitles(destination, page);
  const itineraries = arrangePosts(found.itineraries, order.itineraries);
  const guides = arrangePosts(found.guides, order.guides);
  return (
    <>
      {itineraries.length ? (
        <Row id={`${page}-itineraries-title`} title={titles.itineraries} className={className}>
          {itineraries.map((post) => (
            <div key={post.slug} className="w-[80vw] max-w-[21rem] shrink-0 snap-start sm:w-[21rem]">
              <ItineraryCard itinerary={{ title: post.title, summary: post.summary, image: post.cover, plan: post.plan, href: blogPath(post.slug) }} />
            </div>
          ))}
        </Row>
      ) : null}
      {guides.length ? (
        <Row id={`${page}-guides-title`} title={titles.guides} className={className}>
          {guides.map((post) => (
            <div key={post.slug} className="flex w-[80vw] max-w-[21rem] shrink-0 snap-start sm:w-[21rem]">
              <PostCard post={post} heading="h3" sizes="(min-width: 640px) 336px, 80vw" />
            </div>
          ))}
        </Row>
      ) : null}
    </>
  );
}

function Row({ id, title, className, children }: { id: string; title: string; className: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className={`flex flex-col gap-10 ${className}`}>
      <Rail label={title} heading={{ id, title }}>
        {children}
      </Rail>
    </section>
  );
}
